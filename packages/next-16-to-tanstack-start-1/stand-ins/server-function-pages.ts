// Which pages include each server action, from the module graph Vite builds, as Next.js's action
// manifest records it: a server action runs only for a page that includes it (src/start/next/request.ts,
// pageChecks). vite.config puts this plugin in every environment; written by the Next.js to TanStack Start
// codemod.
//
// Every module's imports and re-exports are read as Vite transforms it (the client, SSR and RSC builds
// together: a page's Client Components import its actions), and a route file reaches an action export
// when a name it imports, through barrels, re-exports, dynamic import() and Client Components, leads to
// it. A layout's route reaches the actions under it for every page below it. The build hands the map to
// the server through server-function-pages-runtime.ts; `vite dev` keeps it in a file the server reads.
// An action no page reaches is a build warning.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as nodePath from "node:path";
import type { Plugin } from "vite";

export interface ServerFunctionPages {
  /** Route files (relative to the app, `src/routes/...`). */
  routes: string[];
  /** `<file>#<export>` of each server action (the file as Start's serverFnMeta names it) -> the route files that reach it. */
  actions: Record<string, string[]>;
}

type Names = Set<string> | "*";
interface ModuleFacts {
  imports: { target: string; names: Names }[];
  reexports: { target: string; names: Map<string, string> | "*" }[];
  actions: string[];
  localActions: string[];
}

const RUNTIME = "server-function-pages-runtime";
// `import <clause> from "x"`, `export <clause> from "x"` (a clause is names in braces, `* as ns` or a
// default name: no `;`, `=`, parentheses or quotes), `import "x"`, `import("x")`.
const STATEMENT =
  /(?:^|[;\n}])\s*(import|export)\s+(type\s+)?((?:[^;=(){}"'`]|\{[^}]*\})*?)\s*from\s*["']([^"']+)["']|(?:^|[;\n}])\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
const ACTION_EXPORT = /export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*serverAction\s*[<(]/g;
// An action a module keeps to itself (an inline action hoisted to module level): part of every page that
// reaches the module.
const ACTION_LOCAL = /(?:^|[;\n])\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*serverAction\s*[<(]/g;
const actionsIn = (code: string) => ({
  actions: [...code.matchAll(ACTION_EXPORT)].flatMap((m) => (m[1] ? [m[1]] : [])),
  localActions: [...code.matchAll(ACTION_LOCAL)].flatMap((m) => (m[1] ? [m[1]] : [])),
});

function namesOf(clause: string): { names: Names; renames: Map<string, string> | "*" } {
  const body = clause.match(/\{([\s\S]*)\}/)?.[1];
  if (/\*/.test(clause) && !body) return { names: "*", renames: "*" };
  const names = new Set<string>();
  const renames = new Map<string, string>();
  for (const part of (body ?? "").split(",")) {
    const [imported, local] = part.replace(/^\s*type\s+/, "").trim().split(/\s+as\s+/);
    if (!imported) continue;
    names.add(imported);
    renames.set(local ?? imported, imported);
  }
  // A default import names `default`; `import x, { y }` names both.
  if (/^\s*[A-Za-z_$][\w$]*\s*(,|$)/.test(clause)) names.add("default");
  return { names, renames };
}

export function serverFunctionPages(options: { routesDir?: string; log?: (line: string) => void } = {}): Plugin {
  const routesDir = options.routesDir ?? "src/routes";
  const log = options.log ?? ((line: string) => console.warn(line));
  const modules = new Map<string, ModuleFacts>();
  let root = process.cwd();
  let serving = false;
  let devFile: string | null = null;
  let devWrite: ReturnType<typeof setTimeout> | null = null;
  let scanned = false;
  const relative = (id: string) => nodePath.relative(root, id).split(nodePath.sep).join("/");
  const isRoute = (id: string) => {
    const file = relative(id);
    return file.startsWith(`${routesDir}/`) && /\.[cm]?[jt]sx?$/.test(file) && !/routeTree\.gen\./.test(file);
  };

  const pages = (): ServerFunctionPages => {
    const actions: Record<string, Set<string>> = {};
    for (const [id, facts] of modules) for (const name of [...facts.actions, ...facts.localActions]) actions[`${relative(id)}#${name}`] ??= new Set();
    const routes = [...modules.keys()].filter(isRoute);
    for (const route of routes) {
      const wanted = new Map<string, Names>();
      const queue: [string, Names][] = [[route, "*"]];
      for (let next = queue.pop(); next; next = queue.pop()) {
        const [id, names] = next;
        const before = wanted.get(id);
        if (before === "*" || (before && names !== "*" && [...names].every((n) => before.has(n)))) continue;
        const merged: Names = names === "*" || before === undefined ? (names === "*" ? "*" : new Set(names)) : new Set([...before, ...names]);
        const first = before === undefined;
        wanted.set(id, merged);
        const facts = modules.get(id);
        if (!facts) continue;
        for (const action of facts.actions)
          if (merged === "*" || merged.has(action)) (actions[`${relative(id)}#${action}`] ??= new Set()).add(relative(route));
        for (const action of facts.localActions) (actions[`${relative(id)}#${action}`] ??= new Set()).add(relative(route));
        // The module's own imports run whatever it is asked for; its re-exports pass on only the names asked.
        if (first) for (const { target, names: imported } of facts.imports) queue.push([target, imported]);
        for (const { target, names: reexported } of facts.reexports) {
          if (reexported === "*") queue.push([target, merged]);
          else {
            const asked = [...reexported].filter(([exported]) => merged === "*" || merged.has(exported)).map(([, imported]) => imported);
            if (asked.length) queue.push([target, new Set(asked)]);
          }
        }
      }
    }
    return {
      routes: routes.map(relative).sort(),
      actions: Object.fromEntries(Object.entries(actions).map(([key, routeFiles]) => [key, [...routeFiles].sort()])),
    };
  };

  const writeDev = () => {
    if (!devFile) return;
    if (devWrite) clearTimeout(devWrite);
    const file = devFile;
    devWrite = setTimeout(() => {
      mkdirSync(nodePath.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(pages()));
    }, 30);
  };

  return {
    name: "next-to-start:server-function-pages",
    enforce: "pre",
    configResolved(config) {
      root = config.root;
      serving = config.command === "serve";
      if (serving) {
        devFile = nodePath.join(root, "node_modules", ".next-to-start", "server-function-pages.json");
        process.env.NEXT_TO_START_SERVER_FUNCTION_PAGES = devFile;
      }
    },
    buildStart() {
      // The server build must import every action module (see src/server.ts below) before the client
      // build has seen the Client Components that import new ones: find them in the app's own files.
      if (serving || scanned) return;
      scanned = true;
      const walk = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entry.name.startsWith(".") || ["node_modules", "dist", "build", "out"].includes(entry.name)) continue;
          const path = nodePath.join(dir, entry.name);
          if (entry.isDirectory()) walk(path);
          else if (/\.[cm]?[jt]sx?$/.test(entry.name) && !modules.has(path)) {
            const text = readFileSync(path, "utf8");
            if (!text.includes("serverAction")) continue;
            const found = actionsIn(text);
            if (found.actions.length || found.localActions.length) modules.set(path, { imports: [], reexports: [], ...found });
          }
        }
      };
      walk(root);
    },
    transform: {
      order: "pre",
      async handler(code, id) {
        const file = id.split("?")[0] ?? id;
        if (file.includes("/node_modules/") || file.startsWith("\0") || !/\.[cm]?[jt]sx?$/.test(file)) return null;
        const facts: ModuleFacts = { imports: [], reexports: [], ...actionsIn(code) };
        for (const match of code.matchAll(STATEMENT)) {
          const [, keyword, typeOnly, clause, from, bare, dynamic] = match;
          if (typeOnly) continue;
          const specifier = from ?? bare ?? dynamic;
          if (!specifier) continue;
          // Reading the graph must never break a transform: a specifier that doesn't resolve here (some
          // resolvers refuse to run from another plugin's transform in vite dev) is left out.
          const resolved = await this.resolve(specifier, file, { skipSelf: true }).catch(() => null);
          const target = resolved?.id.split("?")[0];
          if (!target || resolved?.external || target.includes("/node_modules/")) continue;
          if (dynamic || bare) facts.imports.push({ target, names: dynamic ? "*" : new Set() });
          else if (keyword === "export") facts.reexports.push({ target, names: namesOf(clause ?? "").renames });
          else facts.imports.push({ target, names: namesOf(clause ?? "").names });
        }
        // Start registers a server function only where the server build imports its module: src/server.ts
        // imports the action modules the migration found; this adds the ones written since (seen by the
        // earlier scan builds, through the Client Components that import them).
        if (!serving && file === nodePath.join(root, "src", "server.ts")) {
          const missing = [...modules].filter(([id, f]) => (f.actions.length || f.localActions.length) && id !== file && !code.includes(relative(id).replace(/\.[cm]?[jt]sx?$/, "")));
          if (missing.length) return `${code}\n${missing.map(([id]) => `import ${JSON.stringify(id)};`).join("\n")}\n`;
        }
        const known = modules.get(file);
        if (known) {
          // Another environment (client, SSR, RSC) saw the same file: keep every edge any of them saw.
          known.imports.push(...facts.imports);
          known.reexports.push(...facts.reexports);
          known.actions = [...new Set([...known.actions, ...facts.actions])];
          known.localActions = [...new Set([...known.localActions, ...facts.localActions])];
        } else modules.set(file, facts);
        if (serving) writeDev();
        return null;
      },
    },
    load: {
      order: "pre",
      handler(id) {
        // The Nitro build runs after the client, SSR and RSC builds: the graph is whole by then.
        const file = id.split("?")[0] ?? id;
        if (serving || this.environment?.name !== "nitro" || !file.endsWith(`${RUNTIME}.ts`)) return null;
        const map = pages();
        for (const [key, routeFiles] of Object.entries(map.actions))
          if (!routeFiles.length) log(`[next-to-start] server action ${key} isn't part of any page's modules: calls to it will fail as "Server action not found"; import it from the page that uses it`);
        return readFileSync(file, "utf8").replace(/const PAGES: ServerFunctionPages \| null = null;/, `const PAGES: ServerFunctionPages | null = ${JSON.stringify(map)};`);
      },
    },
  };
}
