// Which pages include each server action, from the module graph Vite builds, as Next.js's action
// manifest records it: a server action runs only for a page that includes it (src/start/next/request.ts,
// pageChecks). vite.config puts this plugin in every environment; written by the Next.js to TanStack Start
// codemod.
//
// Every module is parsed as Vite transforms it (the client, SSR and RSC builds together: a page's Client
// Components import its actions), and a route file reaches an action export when a name it imports,
// through barrels, re-exports, dynamic import() and Client Components, leads to it. A layout's route
// reaches the actions under it for every page below it. Each route file's route id comes from its own
// createFileRoute() call, so the server can ask the app's router which routes a URL is. The build hands
// the map to the server through server-function-pages-runtime.ts; `vite dev` keeps it in a file the server
// reads, rewritten as modules change. An action no page includes is a build warning.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import * as nodePath from "node:path";
import type { createIdResolver, Plugin, ResolvedConfig } from "vite";

/**
 * The hand-over this plugin fills in: server-function-pages-runtime.ts names it, and the map carries it, so a
 * plugin and a runtime file from different versions of the migration stop the build (or, the other way
 * round, the server's start) instead of serving with no map.
 */
export const SERVER_FUNCTION_PAGES_PROTOCOL = "next-to-start/server-function-pages@2";

export interface ServerFunctionPages {
  /** Each route file (relative to the app, `src/routes/...`) and the route id its createFileRoute() names. */
  routes: Record<string, string>;
  /**
   * `<file>#<server function>` of each server action (as Start's serverFnMeta names them: the
   * createServerFn that serverAction() wraps) -> the route files that reach it.
   */
  actions: Record<string, string[]>;
  /** Files under the routes directory the router ignores (a colocated `-data.ts`) -> the route files that import them. */
  helpers: Record<string, string[]>;
  /** The router's ignore rules, as the build read them (its config, else TanStack's defaults). */
  ignore: { prefix: string; pattern: string | null };
  /** SERVER_FUNCTION_PAGES_PROTOCOL: the runtime file takes only a map that carries its own. */
  protocol: string;
  /** This build's: the written server bundle must contain it (the map was filled in, and kept). */
  stamp: string;
}

/** The migration's own stand-ins that call serverAction() inside a function, as they must: never warned about. */
const STAND_IN_ACTION_CALLERS = new Set(["src/start/action-references.browser.ts", "src/start/action-references.rsc.ts", "src/start/action-references.ts", "src/start/actions.ts"]);

type Names = Set<string> | "*";
interface ModuleFacts {
  imports: { target: string; names: Names }[];
  /** `export { a as b } from`: b -> a; `export * from`: "*"; `export * as ns from`: ns -> "*". */
  reexports: { target: string; names: Map<string, string> | "*" }[];
  /** Exported actions: [export name, the server function serverAction() wraps]. */
  actions: [string, string][];
  /** Actions the module keeps to itself (an inline action hoisted to module level), by server function: part of every page that reaches it. */
  localActions: string[];
  /** The route id a route file's createFileRoute() names. */
  routeId: string | null;
  /** Every value the module exports by name (`default` included); null when an `export *` makes that open. */
  exports: string[] | null;
  /** serverAction() calls the graph can't attribute to a module-level const. */
  unplaced: string[];
}

// Loosely typed ESTree, as this.parse returns it: the fields read here are named (so a strict tsconfig's
// noPropertyAccessFromIndexSignature accepts them), each still unknown until checked.
interface Node {
  type: string;
  arguments?: unknown;
  body?: unknown;
  callee?: unknown;
  declaration?: unknown;
  declarations?: unknown;
  declare?: unknown;
  end?: unknown;
  exportKind?: unknown;
  exported?: unknown;
  id?: unknown;
  imported?: unknown;
  importKind?: unknown;
  init?: unknown;
  kind?: unknown;
  local?: unknown;
  name?: unknown;
  object?: unknown;
  property?: unknown;
  source?: unknown;
  specifiers?: unknown;
  start?: unknown;
  value?: unknown;
  [key: string]: unknown;
}

const RUNTIME = "server-function-pages-runtime";
// Next.js compiles JSX in .js and .mjs modules too, so every JavaScript module is read as JSX.
const langOf = (file: string) => (/\.[cm]?tsx$/.test(file) ? "tsx" : /\.[cm]?ts$/.test(file) ? "ts" : "jsx");
const nameOf = (node: unknown): string | null => {
  const n = node as Node | null;
  return !n ? null : n.type === "Identifier" ? (n.name as string) : n.type === "Literal" ? String(n.value) : null;
};
/** The server function a `serverAction(fn, ...)` call wraps (its first argument), or null for anything else. */
const serverActionOf = (init: unknown, fallback: string): string | null => {
  const call = init as Node | null;
  if (call?.type !== "CallExpression" || nameOf(call.callee) !== "serverAction") return null;
  return nameOf((call.arguments as Node[])?.[0]) ?? fallback;
};

type PlainResolve = ReturnType<typeof createIdResolver>;
type PluginEnvironment = Parameters<PlainResolve>[0];

/** Whether resolving a package in this environment registers it with a dependency optimizer (vite dev's browser environment). */
const discoversDependencies = (environment: PluginEnvironment): boolean => {
  const optimizer = (environment as { depsOptimizer?: { options?: { noDiscovery?: boolean } } }).depsOptimizer;
  return Boolean(optimizer) && optimizer?.options?.noDiscovery !== true;
};

/** A declaration TypeScript erases (an interface, a type alias, a namespace of types, anything `declare`d); an enum is a value. */
const typeOnly = (declaration: unknown): boolean => {
  const d = declaration as Node | null;
  return Boolean(d && ((d.type.startsWith("TS") && d.type !== "TSEnumDeclaration") || d.declare === true));
};

// Every node of the tree, depth first.
function* walk(node: unknown): Generator<Node> {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) yield* walk(child);
    return;
  }
  const n = node as Node;
  if (typeof n.type === "string") yield n;
  for (const [key, value] of Object.entries(n)) if (key !== "type" && value && typeof value === "object") yield* walk(value);
}

/** The imports, re-exports, actions and route id of a parsed module; specifiers still unresolved. */
export function moduleFacts(program: Node): {
  /** `lazy`: an `import()` of a literal specifier, which a module loads only when that code runs. */
  imports: { specifier: string; names: Names; lazy?: boolean }[];
  reexports: { specifier: string; names: Map<string, string> | "*" }[];
  actions: [string, string][];
  localActions: string[];
  routeId: string | null;
  exports: string[] | null;
  /** serverAction() calls the graph can't attribute (wrapped, assigned later, in a loop): by the function they wrap. */
  unplaced: string[];
} {
  const exportNames: string[] = [];
  // createFileRoute and the root-route functions, by the names this module binds them to (aliases and
  // namespace imports of TanStack's router and Start packages): how a route file's id is read.
  const routeFns = new Map<string, "file" | "root">();
  const routeNamespaces = new Set<string>();
  const ROUTE_FNS: Record<string, "file" | "root"> = { createFileRoute: "file", createLazyFileRoute: "file", createRootRoute: "root", createRootRouteWithContext: "root" };
  const placed = new Set<unknown>();
  let exportsAll = false;
  const imports: { specifier: string; names: Names; lazy?: boolean }[] = [];
  const reexports: { specifier: string; names: Map<string, string> | "*" }[] = [];
  const actions: [string, string][] = [];
  const localActions: [string, string][] = [];
  // `export { local as name }` and `export default local`, wherever they stand: an action's exported names
  // are whatever the module exports its binding as (the action itself is the $fn it wraps).
  const exportedAs: [string, string][] = [];
  let routeId: string | null = null;
  for (const statement of (program.body as Node[]) ?? []) {
    const source = (statement.source as Node | undefined)?.value;
    if (statement.type === "ImportDeclaration" && typeof source === "string") {
      if (statement.importKind === "type") continue;
      const fromRouter = /^@tanstack\/(?:[a-z]+-)?(?:router|start)(?:$|\/)/.test(source);
      const names = new Set<string>();
      let all = false;
      for (const specifier of (statement.specifiers as Node[]) ?? []) {
        if (specifier.importKind === "type") continue;
        if (fromRouter) {
          const local = nameOf(specifier.local);
          const kind = ROUTE_FNS[nameOf(specifier.imported) ?? ""];
          if (local && specifier.type === "ImportNamespaceSpecifier") routeNamespaces.add(local);
          else if (local && kind) routeFns.set(local, kind);
        }
        if (specifier.type === "ImportNamespaceSpecifier") all = true;
        else if (specifier.type === "ImportDefaultSpecifier") names.add("default");
        else {
          const imported = nameOf(specifier.imported);
          if (imported) names.add(imported);
        }
      }
      imports.push({ specifier: source, names: all ? "*" : names });
    } else if (statement.type === "ExportAllDeclaration" && typeof source === "string") {
      // `export type * from`: names that can be imported, without an edge; which ones isn't read, so the list is open.
      if (statement.exportKind === "type") {
        exportsAll = true;
        continue;
      }
      const as = nameOf(statement.exported);
      reexports.push({ specifier: source, names: as ? new Map([[as, "*"]]) : "*" });
      if (as) exportNames.push(as);
      else exportsAll = true;
    } else if (statement.type === "ExportNamedDeclaration") {
      // Types (`export type`, `export interface`, `declare`, `export type {...} from`): names a module may import,
      // with or without `type` (TypeScript erases the import either way), never actions, and no edge to follow.
      if (statement.exportKind === "type" || typeOnly(statement.declaration)) {
        const declaration = statement.declaration as Node | null;
        const declared = declaration?.type === "VariableDeclaration" ? (declaration.declarations as Node[]).map((d) => nameOf(d.id)) : [nameOf(declaration?.id)];
        for (const name of declared) if (name) exportNames.push(name);
        for (const specifier of (statement.specifiers as Node[]) ?? []) {
          const exported = nameOf(specifier.exported) ?? nameOf(specifier.local);
          if (exported) exportNames.push(exported);
        }
        continue;
      }
      if (typeof source === "string") {
        const names = new Map<string, string>();
        for (const specifier of (statement.specifiers as Node[]) ?? []) {
          if (specifier.exportKind === "type") {
            const exported = nameOf(specifier.exported) ?? nameOf(specifier.local);
            if (exported) exportNames.push(exported);
            continue;
          }
          const local = nameOf(specifier.local);
          const exported = nameOf(specifier.exported) ?? local;
          if (local && exported) names.set(exported, local);
        }
        reexports.push({ specifier: source, names });
        exportNames.push(...names.keys());
      } else {
        const declaration = statement.declaration as Node | null;
        if (declaration?.type === "VariableDeclaration")
          for (const declarator of declaration.declarations as Node[]) {
            const name = nameOf(declarator.id);
            if (name) exportNames.push(name);
            const fn = name && serverActionOf(declarator.init, name);
            if (name && fn) {
              actions.push([name, fn]);
              placed.add(declarator.init);
            }
          }
        else if (declaration) {
          const name = nameOf(declaration.id);
          if (name) exportNames.push(name);
        }
        for (const specifier of (statement.specifiers as Node[]) ?? []) {
          const local = nameOf(specifier.local);
          const exported = nameOf(specifier.exported) ?? local;
          if (exported) exportNames.push(exported);
          if (specifier.exportKind === "type") continue;
          if (local && exported) exportedAs.push([local, exported]);
        }
      }
    } else if (statement.type === "ExportDefaultDeclaration") {
      exportNames.push("default");
      const local = nameOf(statement.declaration);
      if (local && (statement.declaration as Node).type === "Identifier") exportedAs.push([local, "default"]);
    } else if (statement.type === "VariableDeclaration") {
      for (const declarator of statement.declarations as Node[]) {
        const name = nameOf(declarator.id);
        const fn = name && serverActionOf(declarator.init, name);
        if (name && fn) {
          localActions.push([name, fn]);
          placed.add(declarator.init);
        }
      }
    }
  }
  // A module-level action exported by name (under one name or several) is that export; one not exported is
  // the module's own (an inline action), part of every page that reaches the module.
  const ownActions: [string, string][] = [];
  for (const [local, fn] of localActions) {
    const names = exportedAs.filter(([name]) => name === local).map(([, exported]) => exported);
    if (names.length) for (const name of names) actions.push([name, fn]);
    else ownActions.push([local, fn]);
  }
  const unplaced: string[] = [];
  for (const node of walk(program)) {
    if (node.type === "ImportExpression") {
      const source = node.source as Node;
      if (source?.type === "Literal" && typeof source.value === "string") imports.push({ specifier: source.value, names: "*", lazy: true });
    } else if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const first = (node.arguments as Node[])?.[0];
      // The route function this call is, through the module's own binding of it.
      const kind =
        callee?.type === "Identifier" ? routeFns.get(callee.name as string)
        : callee?.type === "MemberExpression" && routeNamespaces.has(nameOf(callee.object) ?? "") ? ROUTE_FNS[nameOf(callee.property) ?? ""]
        : undefined;
      if (kind === "file" && first?.type === "Literal" && typeof first.value === "string") routeId = first.value;
      else if (kind === "root") routeId = "__root__";
      if (nameOf(callee) === "serverAction" && !placed.has(node)) unplaced.push(nameOf(first) ?? "an action");
    }
  }
  return { imports, reexports, actions, localActions: ownActions.map(([, fn]) => fn), routeId, exports: exportsAll ? null : exportNames, unplaced };
}

export function serverFunctionPages(
  options: { routesDir?: string; routeFileIgnorePrefix?: string; routeFileIgnorePattern?: string; log?: (line: string) => void } = {},
): Plugin {
  const routesDir = options.routesDir ?? "src/routes";
  // The router's own rule for files under the routes directory that aren't routes: the options, else the
  // app's tsr.config.json, else TanStack's defaults (a `-` prefix).
  let ignore: { prefix: string; pattern: string | null } = { prefix: options.routeFileIgnorePrefix ?? "-", pattern: options.routeFileIgnorePattern ?? null };
  const log = options.log ?? ((line: string) => console.warn(line));
  // Per module, per environment: an edit replaces what that environment read, a deletion drops it.
  const modules = new Map<string, Map<string, ModuleFacts>>();
  const actionFiles = new Set<string>();
  let root = process.cwd();
  let serving = false;
  let viteConfig: ResolvedConfig | undefined;
  let scanned = false;
  let devFile: string | null = null;
  let devWrite: ReturnType<typeof setTimeout> | null = null;
  let handedOver = false;
  let bundled = false;
  let nitroFailed = false;
  const stamp = `${SERVER_FUNCTION_PAGES_PROTOCOL}#${randomUUID()}`;
  const relative = (id: string) => nodePath.relative(root, id).split(nodePath.sep).join("/");
  const underRoutes = (id: string) => {
    const file = relative(id);
    return file.startsWith(`${routesDir}/`) && /\.[cm]?[jt]sx?$/.test(file) && !/routeTree\.gen\./.test(file);
  };
  /** A file the router skips: any segment of its path under the routes directory starts with the prefix or matches the pattern. */
  const ignored = (id: string) => {
    const parts = relative(id).slice(routesDir.length + 1).split("/");
    return parts.some((part) => (ignore.prefix && part.startsWith(ignore.prefix)) || (ignore.pattern !== null && new RegExp(ignore.pattern).test(part)));
  };
  const isRoute = (id: string) => underRoutes(id) && !ignored(id);
  const merged = (id: string): ModuleFacts | undefined => {
    const views = modules.get(id);
    if (!views?.size) return undefined;
    const all = [...views.values()];
    return {
      imports: all.flatMap((f) => f.imports),
      reexports: all.flatMap((f) => f.reexports),
      actions: [...new Map(all.flatMap((f) => f.actions).map((pair) => [pair.join("#"), pair])).values()],
      localActions: [...new Set(all.flatMap((f) => f.localActions))],
      routeId: all.find((f) => f.routeId)?.routeId ?? null,
      exports: all.some((f) => f.exports === null) ? null : [...new Set(all.flatMap((f) => f.exports ?? []))],
      unplaced: [...new Set(all.flatMap((f) => f.unplaced))],
    };
  };

  // What a page reaches: from its route file, every module it imports runs (whatever it is asked for), and a
  // re-export passes on only the names asked of it; an exported action is reached when its name is asked, a
  // module's own actions when the module is. `wanted` holds what each reached module was asked; the walk
  // stops when nothing asks for more. The result is the least fixpoint, whatever the order things arrive in:
  // a walk can be continued when more of the graph is known, and gives what a walk from scratch would.
  /** One reached module, asked for `asked`: its actions, and (on its first visit, `first`) its imports, queued. */
  const expand = (id: string, asked: Names, first: boolean, queue: [string, Names][], factsOf: (id: string) => ModuleFacts | undefined, onAction: (key: string) => void) => {
    const f = factsOf(id);
    if (!f) return;
    for (const [name, fn] of f.actions) if (asked === "*" || asked.has(name)) onAction(`${relative(id)}#${fn}`);
    for (const fn of f.localActions) onAction(`${relative(id)}#${fn}`);
    // The module's own imports run whatever it is asked for; its re-exports pass on only the names asked.
    if (first) for (const { target, names: imported } of f.imports) queue.push([target, imported]);
    for (const { target, names: reexported } of f.reexports) {
      if (reexported === "*") queue.push([target, asked]);
      else {
        const passed = [...reexported].filter(([exported]) => asked === "*" || asked.has(exported));
        if (passed.some(([, imported]) => imported === "*")) queue.push([target, "*"]);
        const named = passed.map(([, imported]) => imported).filter((n) => n !== "*");
        if (named.length) queue.push([target, new Set(named)]);
      }
    }
  };
  /** Walk the queue to its end, into `wanted`; `onReach` once per newly reached module. */
  const drain = (queue: [string, Names][], wanted: Map<string, Names>, factsOf: (id: string) => ModuleFacts | undefined, onReach: (id: string) => void, onAction: (key: string) => void) => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [id, names] = next;
      const before = wanted.get(id);
      if (before === "*" || (before && names !== "*" && [...names].every((n) => before.has(n)))) continue;
      const asked: Names = names === "*" || before === undefined ? (names === "*" ? "*" : new Set(names)) : new Set([...before, ...names]);
      wanted.set(id, asked);
      if (before === undefined) onReach(id);
      expand(id, asked, before === undefined, queue, factsOf, onAction);
    }
    return wanted;
  };

  // vite dev's map, kept as modules arrive instead of recomputed: on a large monorepo app a cold start
  // transforms ~11,500 modules, and walking every page over the whole graph on each write took most of its CPU.
  // A module seen for the first time, or one whose facts only grew (another environment's view of it, the
  // same text again), continues the walks of the pages that reached it; one that lost an edge, an action
  // or its route id (an edit, a deletion) makes only those pages walk again from their route file, before
  // the next write. The map written is the one compute() gives for the same modules (tests check both).
  const dev = {
    facts: new Map<string, ModuleFacts>(),
    routes: new Set<string>(),
    walks: new Map<string, { wanted: Map<string, Names>; actions: Set<string> }>(),
    /** Module -> the pages whose walk reached it. */
    reachedBy: new Map<string, Set<string>>(),
    /** Pages to walk again from their route file before the next write. */
    stale: new Set<string>(),
  };
  const isPage = (id: string, f: ModuleFacts) => isRoute(id) || (Boolean(f.routeId) && !id.includes("/node_modules/"));
  const reach = (route: string) => (id: string) => {
    let pages = dev.reachedBy.get(id);
    if (!pages) dev.reachedBy.set(id, (pages = new Set()));
    pages.add(route);
  };
  const dropWalk = (route: string) => {
    const walk = dev.walks.get(route);
    if (walk) for (const id of walk.wanted.keys()) dev.reachedBy.get(id)?.delete(route);
    dev.walks.delete(route);
  };
  /** Whether `next` keeps everything of `old` that a walk reads (so continuing the walks is enough). */
  const grew = (old: ModuleFacts, next: ModuleFacts) => {
    const names = (n: Names) => (n === "*" ? "*" : [...n].sort().join(","));
    const contains = <T>(from: T[], to: T[], key: (item: T) => string) => {
      const have = new Set(to.map(key));
      return from.every((item) => have.has(key(item)));
    };
    return old.routeId === next.routeId &&
      contains(old.imports, next.imports, (i) => `${i.target}\0${names(i.names)}`) &&
      contains(old.reexports, next.reexports, (r) => `${r.target}\0${r.names === "*" ? "*" : [...r.names].map((pair) => pair.join("=")).sort().join(",")}`) &&
      contains(old.actions, next.actions, (pair) => pair.join("#")) &&
      contains(old.localActions, next.localActions, (fn) => fn);
  };
  // A failure part-way through an update would leave pages with the reach they had before it (wider, if the
  // change removed an edge): any failure instead makes every page walk again from its route file, and if even
  // that can't be set up, the dev map is withdrawn (the runtime refuses every call without one) until a write
  // succeeds. `failNextUpdate` is the tests' way in (api.failNextDevUpdate).
  let failNextUpdate = false;
  let devBroken = false;
  const restartAllWalks = (why: string) => {
    log(`[next-to-start] the dev map's update failed (${why}); every page is walked again before the next write`);
    try {
      for (const route of Array.from(dev.walks.keys())) dropWalk(route);
      dev.routes.clear();
      for (const [id, f] of dev.facts) if (isPage(id, f)) dev.routes.add(id);
      dev.stale.clear();
      for (const route of dev.routes) dev.stale.add(route);
    } catch (error) {
      devBroken = true;
      log(`[next-to-start] the dev map can't be rebuilt (${error instanceof Error ? error.message : String(error)}); it is withdrawn, so every server function call is refused until it is`);
    }
  };
  /** A module's views changed (or it was deleted): bring the dev map's walks up to date. */
  const devChanged = (id: string) => {
    try {
      devChangedUnchecked(id);
    } catch (error) {
      restartAllWalks(`${relative(id)}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const devChangedUnchecked = (id: string) => {
    const old = dev.facts.get(id);
    const next = merged(id);
    if (next) dev.facts.set(id, next);
    else dev.facts.delete(id);
    if (failNextUpdate) {
      failNextUpdate = false;
      throw new Error("injected failure");
    }
    const page = next !== undefined && isPage(id, next);
    if (page && !dev.routes.has(id)) {
      dev.routes.add(id);
      dev.stale.add(id);
    } else if (!page && dev.routes.has(id)) {
      dev.routes.delete(id);
      dev.stale.delete(id);
      dropWalk(id);
    }
    const factsOf = (m: string) => dev.facts.get(m);
    for (const route of Array.from(dev.reachedBy.get(id) ?? [])) {
      const walk = dev.walks.get(route);
      if (!walk || dev.stale.has(route)) continue;
      const asked = walk.wanted.get(id);
      if (next && asked !== undefined && (!old || grew(old, next))) {
        const queue: [string, Names][] = [];
        const onAction = (key: string) => walk.actions.add(key);
        expand(id, asked, true, queue, factsOf, onAction);
        drain(queue, walk.wanted, factsOf, reach(route), onAction);
      } else dev.stale.add(route);
    }
  };
  /** The dev map: the pages walked again where they must be, then the same map compute() gives. */
  const devPages = (): ServerFunctionPages => {
    if (devBroken) throw new Error("the dev map couldn't be rebuilt after a failed update");
    const factsOf = (m: string) => dev.facts.get(m);
    for (const route of dev.stale) {
      dropWalk(route);
      if (!dev.routes.has(route)) continue;
      const walk = { wanted: new Map<string, Names>(), actions: new Set<string>() };
      dev.walks.set(route, walk);
      reach(route)(route);
      drain([[route, "*"]], walk.wanted, factsOf, reach(route), (key) => walk.actions.add(key));
    }
    dev.stale.clear();
    const actions: Record<string, string[]> = {};
    for (const [id, f] of dev.facts) for (const fn of [...f.actions.map(([, fn]) => fn), ...f.localActions]) actions[`${relative(id)}#${fn}`] ??= [];
    for (const [route, walk] of dev.walks) for (const key of walk.actions) (actions[key] ??= []).push(relative(route));
    const helpers: Record<string, string[]> = {};
    for (const id of dev.facts.keys())
      if (underRoutes(id) && ignored(id)) helpers[relative(id)] = [...(dev.reachedBy.get(id) ?? [])].filter((route) => dev.walks.has(route)).map(relative);
    const sorted = (record: Record<string, string[]>) =>
      Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)).map(([key, files]) => [key, [...new Set(files)].sort()]));
    return {
      routes: Object.fromEntries([...dev.routes].flatMap((id): [string, string][] => {
        const routeId = dev.facts.get(id)?.routeId;
        return routeId ? [[relative(id), routeId]] : [];
      }).sort(([a], [b]) => a.localeCompare(b))),
      actions: sorted(actions),
      helpers: sorted(helpers),
      ignore,
      protocol: SERVER_FUNCTION_PAGES_PROTOCOL,
      stamp,
    };
  };

  /** The map, what can't be read into it (a build error), and actions it can't attribute (a warning). */
  const compute = (): { pages: ServerFunctionPages; unreadable: string[]; unplaced: string[]; unknownImports: string[] } => {
    const facts = new Map([...modules.keys()].flatMap((id) => {
      const f = merged(id);
      return f ? [[id, f] as const] : [];
    }));
    const actions: Record<string, Set<string>> = {};
    const unreadable: string[] = [];
    const unknownImports: string[] = [];
    for (const [id, f] of facts) for (const fn of [...f.actions.map(([, fn]) => fn), ...f.localActions]) actions[`${relative(id)}#${fn}`] ??= new Set();
    // An import from a module with actions must name what it exports: otherwise its names were misread,
    // and the pages it serves would lose their actions.
    for (const [id, f] of facts)
      for (const { target, names } of f.imports) {
        const into = facts.get(target);
        if (!into?.actions.length || names === "*" || into.exports === null) continue;
        // Not exported in any form (as a value or a type): the program is tsc's to judge, so this is a warning;
        // the worst a misread does here is leave an action off a page, where it's refused.
        for (const name of names) if (!into.exports.includes(name)) unknownImports.push(`${relative(id)} imports ${name} from ${relative(target)}, which doesn't export it`);
      }
    // Route files: those under the routes directory, and any module that declares a file route (a routes
    // directory set elsewhere, in tsr.config.json or the Start plugin's options), so the server knows its
    // functions are a page's wherever the files live.
    const routes = [...facts.keys()].filter((id) => isRoute(id) || (Boolean(facts.get(id)?.routeId) && !id.includes("/node_modules/")));
    // A route file whose id can't be read would leave its functions without a route: the server refuses them.
    for (const route of routes.filter(isRoute)) if (!facts.get(route)?.routeId) unreadable.push(`${relative(route)}: its route id (createFileRoute("..."), through its import) can't be read`);
    const unplaced = [...facts].filter(([id]) => !STAND_IN_ACTION_CALLERS.has(relative(id))).flatMap(([id, f]) => f.unplaced.map((fn) => `${relative(id)}: ${fn}`));
    const helpers: Record<string, Set<string>> = {};
    for (const id of facts.keys()) if (underRoutes(id) && ignored(id)) helpers[relative(id)] = new Set();
    for (const route of routes) {
      const page = relative(route);
      drain([[route, "*"]], new Map(), (id) => facts.get(id), (id) => helpers[relative(id)]?.add(page), (key) => (actions[key] ??= new Set()).add(page));
    }
    return {
      pages: {
        routes: Object.fromEntries(routes.flatMap((id): [string, string][] => {
          const routeId = facts.get(id)?.routeId;
          return routeId ? [[relative(id), routeId]] : [];
        }).sort(([a], [b]) => a.localeCompare(b))),
        actions: Object.fromEntries(Object.entries(actions).sort(([a], [b]) => a.localeCompare(b)).map(([key, files]) => [key, [...files].sort()])),
        helpers: Object.fromEntries(Object.entries(helpers).sort(([a], [b]) => a.localeCompare(b)).map(([key, files]) => [key, [...files].sort()])),
        ignore,
        protocol: SERVER_FUNCTION_PAGES_PROTOCOL,
        stamp,
      },
      unreadable,
      unplaced,
      unknownImports: [...new Set(unknownImports)],
    };
  };

  // Coalesced: one write 30 ms after the last change (longer when a write itself takes long, so writing
  // never takes more than a fraction of the time).
  let lastWriteMs = 0;
  const writeDev = () => {
    const file = devFile;
    if (!file) return;
    if (devWrite) clearTimeout(devWrite);
    devWrite = setTimeout(() => {
      const started = performance.now();
      let pages: ServerFunctionPages;
      try {
        pages = devPages();
      } catch (error) {
        // No map rather than an outdated one: the runtime refuses every call until a write succeeds.
        rmSync(file, { force: true });
        restartAllWalks(error instanceof Error ? error.message : String(error));
        return;
      }
      // Written whole, then renamed over the old one: a request never reads half a file.
      mkdirSync(nodePath.dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      writeFileSync(temporary, JSON.stringify(pages));
      renameSync(temporary, file);
      lastWriteMs = performance.now() - started;
    }, Math.min(250, Math.max(30, 3 * lastWriteMs)));
  };

  // In vite dev, resolving a package from a browser module registers it with Vite's dependency optimizer,
  // whether or not the browser will import it. This plugin reads the source, so it also sees the imports
  // TypeScript erases (`import { type T } from "pkg"`, a name used only as a type); Vite's scan compiles
  // the module and never has them. Registered after the scan, such a package is bundled late, and when
  // that changes a bundle the page already runs, Vite reloads the document under the user. An installed
  // package is never part of the graph (only the app's and its workspace's modules are), so it is
  // recognised with Vite's own resolver (the config's aliases and tsconfig paths, no optimizer) and left
  // unresolved. Anything else (a workspace package, a specifier only a plugin resolves) goes through
  // this.resolve as before.
  let plainResolve: PlainResolve | null | undefined;
  const installedDependency = async (environment: PluginEnvironment | undefined, specifier: string, importer: string): Promise<boolean> => {
    if (!serving || !viteConfig || !environment || !discoversDependencies(environment)) return false;
    if (/^[./\\#]/.test(specifier) || specifier.charCodeAt(0) === 0 || /^[a-z][a-z\d+.-]*:/i.test(specifier)) return false;
    try {
      if (plainResolve === undefined) plainResolve = (await import("vite")).createIdResolver(viteConfig);
      const target = (await plainResolve?.(environment, specifier, importer))?.split("?")[0];
      return Boolean(target && nodePath.isAbsolute(target) && target.split(/[\\/]/).includes("node_modules"));
    } catch {
      if (plainResolve === undefined) plainResolve = null;
      return false;
    }
  };

  return {
    name: "next-to-start:server-function-pages",
    enforce: "pre",
    api: { devPages, computedPages: () => compute().pages, failNextDevUpdate: () => { failNextUpdate = true; } },
    configResolved(config) {
      root = config.root;
      viteConfig = config;
      if (options.routeFileIgnorePrefix === undefined && options.routeFileIgnorePattern === undefined) {
        try {
          const tsr = JSON.parse(readFileSync(nodePath.join(root, "tsr.config.json"), "utf8")) as { routeFileIgnorePrefix?: string; routeFileIgnorePattern?: string };
          ignore = { prefix: tsr.routeFileIgnorePrefix ?? ignore.prefix, pattern: tsr.routeFileIgnorePattern ?? ignore.pattern };
        } catch {
          // No tsr.config.json: TanStack's defaults.
        }
      }
      serving = config.command === "serve";
      if (serving) {
        devFile = nodePath.join(root, "node_modules", ".next-to-start", "server-function-pages.json");
        process.env.NEXT_TO_START_SERVER_FUNCTION_PAGES = devFile;
      }
    },
    configureServer(server) {
      server.watcher.on("unlink", (path) => {
        const id = nodePath.resolve(path);
        if (modules.delete(id)) {
          devChanged(id);
          writeDev();
        }
      });
    },
    buildStart() {
      if (this.environment?.name === "nitro") {
        handedOver = false;
        bundled = false;
        nitroFailed = false;
      }
      // The server build must import every action module (see src/server.ts below) before the client
      // build has seen the Client Components that import new ones: find them in the app's own files, parsed.
      // This only decides what src/server.ts imports; which pages include an action comes from the graph.
      if (serving || scanned) return;
      scanned = true;
      const visit = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entry.name.startsWith(".") || ["node_modules", "dist", "build", "out"].includes(entry.name)) continue;
          const path = nodePath.join(dir, entry.name);
          if (entry.isDirectory()) visit(path);
          else if (/\.[cm]?[jt]sx?$/.test(entry.name)) {
            const text = readFileSync(path, "utf8");
            if (!text.includes("serverAction")) continue;
            try {
              const read = moduleFacts(this.parse(text, { lang: langOf(path) } as never) as unknown as Node);
              if (read.actions.length || read.localActions.length) actionFiles.add(path);
            } catch {
              // Not parseable here: its own transform reports it if a page needs it.
            }
          }
        }
      };
      visit(root);
    },
    transform: {
      order: "pre",
      async handler(code, id) {
        const file = id.split("?")[0] ?? id;
        if (file.includes("/node_modules/") || file.startsWith("\0") || !/\.[cm]?[jt]sx?$/.test(file)) return null;
        const environment = this.environment?.name ?? "default";
        // Start registers a server function only where the server build imports its module: src/server.ts
        // imports the action modules the migration found; this adds the ones written since.
        if (!serving && file === nodePath.join(root, "src", "server.ts")) {
          // What it imports, parsed (not a substring of its text: lib/actions/auth is in lib/actions/auth-extra
          // and in a comment), resolved from src/ and compared without extensions.
          const withoutExtension = (path: string) => path.replace(/\.[cm]?[jt]sx?$/, "");
          let imported = new Set<string>();
          try {
            const program = this.parse(code, { lang: "ts" } as never) as unknown as Node;
            imported = new Set(((program.body as Node[]) ?? []).flatMap((statement) => {
              const specifier = (statement.source as Node | undefined)?.value;
              return statement.type === "ImportDeclaration" && typeof specifier === "string" && specifier.startsWith(".")
                ? [withoutExtension(nodePath.resolve(nodePath.dirname(file), specifier))]
                : [];
            }));
          } catch {
            // Unparseable: import every action module again; a module imported twice registers once.
          }
          const missing = [...actionFiles].filter((path) => path !== file && !imported.has(withoutExtension(path)));
          if (missing.length) return `${code}\n${missing.map((path) => `import ${JSON.stringify(path)};`).join("\n")}\n`;
          return null;
        }
        // `walked`: read from disk because nothing has loaded it yet; then everything it imports is followed too.
        const record = async (source: string, module: string, followed: Set<string>, walked = false): Promise<void> => {
          let program: Node;
          try {
            program = this.parse(source, { lang: langOf(module) } as never) as unknown as Node;
          } catch (error) {
            // Failing safe: a module whose imports can't be read would leave actions out of their pages.
            const message = `[next-to-start] can't read the imports of ${relative(module)} for which pages include each server action: ${error instanceof Error ? error.message : String(error)}`;
            if (serving) log(message);
            else this.error(message);
            return;
          }
          const read = moduleFacts(program);
          const resolve = async (specifier: string) => {
            if (await installedDependency(this.environment, specifier, module)) return null;
            // Reading the graph must never break a transform: a specifier that doesn't resolve here (some
            // resolvers refuse to run from another plugin's transform in vite dev) is left out.
            const resolved = await this.resolve(specifier, module, { skipSelf: true }).catch(() => null);
            const target = resolved?.id.split("?")[0];
            return !target || resolved?.external || target.includes("/node_modules/") ? null : target;
          };
          const facts: ModuleFacts = { imports: [], reexports: [], actions: read.actions, localActions: read.localActions, routeId: read.routeId, exports: read.exports, unplaced: read.unplaced };
          if (serving && !STAND_IN_ACTION_CALLERS.has(relative(module))) for (const fn of read.unplaced) log(`[next-to-start] a server action in ${relative(module)}: ${fn} can't be attributed to a page (wrapped, assigned later or made in a loop); calls to it answer "Server action not found"`);
          const lazy: string[] = [];
          for (const { specifier, names, lazy: isLazy } of read.imports) {
            const target = await resolve(specifier);
            if (!target) continue;
            facts.imports.push({ target, names });
            if (isLazy) lazy.push(target);
          }
          for (const { specifier, names } of read.reexports) {
            const target = await resolve(specifier);
            if (target) facts.reexports.push({ target, names });
          }
          const toFollow = walked ? [...facts.imports, ...facts.reexports].map(({ target }) => target) : lazy;
          const views = modules.get(module) ?? new Map<string, ModuleFacts>();
          views.set(environment, facts);
          modules.set(module, views);
          if (serving) devChanged(module);
          // vite dev transforms a module only when it's first loaded, and an import() runs only when its
          // code does: the action facade loads its implementation that way. Read such a module from disk
          // now, so what it imports is in the map before any call, as it is in a build.
          if (serving)
            for (const target of toFollow) {
              if (followed.has(target) || modules.get(target)?.has(environment) || !/\.[cm]?[jt]sx?$/.test(target)) continue;
              followed.add(target);
              let text: string;
              try {
                text = readFileSync(target, "utf8");
              } catch {
                continue;
              }
              await record(text, target, followed, true);
            }
        };
        await record(code, file, new Set([file]));
        if (serving) writeDev();
        return null;
      },
    },
    // The written server bundle, read back: wherever the hand-over landed, this build's map must be in the
    // same chunk. A map that wasn't filled in (or was, and then dropped) stops the build here.
    writeBundle(_options, bundle) {
      if (serving) return;
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        const ids = (chunk as { moduleIds?: readonly string[] }).moduleIds ?? Object.keys((chunk as { modules?: Record<string, unknown> }).modules ?? {});
        if (!ids.some((id) => (id.split("?")[0] ?? id).endsWith(`${RUNTIME}.ts`))) continue;
        if (!chunk.code.includes(stamp))
          this.error(`[next-to-start] the server bundle ${chunk.fileName} has src/start/${RUNTIME}.ts without this build's map of which pages include each server action: the server would refuse every server action and route function`);
        bundled = true;
      }
    },
    renderError() {
      if (this.environment?.name === "nitro") nitroFailed = true;
    },
    closeBundle(error) {
      // Rolldown can close again without an error after the original failed close.
      if (error && this.environment?.name === "nitro") nitroFailed = true;
      // Filled in, but in no chunk this build wrote: the server would start without it.
      if (!serving && !nitroFailed && handedOver && !bundled && this.environment?.name === "nitro")
        this.error(`[next-to-start] the server build filled in src/start/${RUNTIME}.ts's map, but no chunk it wrote contains it: the server would refuse every server action and route function`);
    },
    buildEnd(error) {
      if (error && this.environment?.name === "nitro") nitroFailed = true;
      // The server build that never loaded the hand-over (it isn't among Nitro's plugins) would run without the map.
      if (!error && !serving && this.environment?.name === "nitro" && !handedOver)
        this.error(`[next-to-start] the server build didn't load src/start/${RUNTIME}.ts (it must be in nitro({ plugins })), so the server can't be given the map of which pages include each server action`);
    },
    load: {
      order: "pre",
      handler(id) {
        // The Nitro build runs after the client, SSR and RSC builds: the graph is whole by then.
        const file = id.split("?")[0] ?? id;
        if (serving || this.environment?.name !== "nitro" || !file.endsWith(`${RUNTIME}.ts`)) return null;
        const { pages, unreadable, unplaced, unknownImports } = compute();
        for (const line of unknownImports)
          log(`[next-to-start] ${line} as a value or a type: if it does, the build misread it and the server actions it leads to may be refused on that page; if it doesn't, tsc reports it`);
        for (const line of unplaced)
          log(`[next-to-start] a server action in ${line} isn't a module-level \`const x = serverAction(...)\` (it is wrapped, assigned later or made in a loop): the build can't tell which pages include it, so calls to it answer "Server action not found"; declare it as one`);
        if (unreadable.length)
          this.error(`[next-to-start] which pages include each server action can't be worked out:\n${[...new Set(unreadable)].map((line) => `  ${line}`).join("\n")}`);
        for (const [key, routeFiles] of Object.entries(pages.actions))
          if (!routeFiles.length) log(`[next-to-start] server action ${key} isn't part of any page's modules: calls to it will fail as "Server action not found"; import it from the page or a layout that uses it`);
        // The placeholder as the app's formatter left it (the codemod formats stand-ins with the app's own
        // config: no semicolons, other spacing). Not found, the server would run without the map and refuse
        // every action: the build stops instead.
        const source = readFileSync(file, "utf8");
        // The runtime file this plugin was written with: a string literal, so the formatter's quotes don't matter.
        if (!new RegExp(`["'\`]${SERVER_FUNCTION_PAGES_PROTOCOL.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}["'\`]`).test(source))
          this.error(`[next-to-start] ${relative(file)} isn't the runtime file this plugin hands its map to (it doesn't name ${SERVER_FUNCTION_PAGES_PROTOCOL}): take src/start/server-function-pages.ts and ${relative(file)} from the same version of the migration`);
        // The placeholder found by parsing: one module-level `const PAGES = null`, whatever the formatter did
        // to its layout, and never a copy of its text in a comment or a string.
        let program: Node;
        try {
          program = this.parse(source, { lang: "ts" } as never) as unknown as Node;
        } catch (error) {
          return this.error(`[next-to-start] ${relative(file)} can't be read: ${error instanceof Error ? error.message : String(error)}`);
        }
        const placeholders = ((program.body as Node[]) ?? []).flatMap((statement) =>
          statement.type === "VariableDeclaration" && statement.kind === "const"
            ? (statement.declarations as Node[]).filter((declarator) => nameOf(declarator.id) === "PAGES")
            : [],
        );
        const init = placeholders[0]?.init as Node | null | undefined;
        if (placeholders.length !== 1 || init?.type !== "Literal" || init.value !== null)
          return this.error(`[next-to-start] ${relative(file)} no longer has its one \`const PAGES: ServerFunctionPages | null = null\` placeholder (${placeholders.length} found), so the server can't be given the map of which pages include each server action`);
        handedOver = true;
        return source.slice(0, init.start as number) + JSON.stringify(pages) + source.slice(init.end as number);
      },
    },
  };
}
