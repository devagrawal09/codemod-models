// What `vite dev` needs to run the server the way the build does. Start's RSC support inlines every
// server dependency there (ssr.noExternal), so the page renders with one React, and @vitejs/plugin-rsc
// turns their CommonJS into ESM in the module runner. The build bundles all of it instead, so none of
// this applies to it. Written by the Next.js to TanStack Start codemod; vite.config uses it.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import * as nodePath from "node:path";
import { parseSync, type DevEnvironment, type Plugin } from "vite";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import { fillForwardedHeaders } from "./forwarded-headers.ts";

/** Take the socket defaults and record URL normalization before crossing into Vite's Web request worker. */
export function forwardedHeadersDev(): Plugin {
  return {
    name: "next-to-start:dev-forwarded-headers",
    apply: "serve",
    // Public assets have a pre middleware that can dispatch to Nitro before the rest of Vite.
    enforce: "pre",
    configureServer(server) {
      function recordNormalization(req: IncomingMessage) {
        // The worker receives the parsed URL, not IncomingMessage.url. Record
        // only whether parsing changed the path. Remove every client value:
        // srvx reads req.headers for lookups but req.rawHeaders when forwarding.
        const marker = "x-middleware-next-to-start-normalized-path";
        Reflect.deleteProperty(req.headers, marker);
        for (let i = req.rawHeaders.length - 2; i >= 0; i -= 2)
          if (req.rawHeaders[i]?.toLowerCase() === marker) req.rawHeaders.splice(i, 2);
        const path = req.url?.split("?", 1)[0];
        if (path?.startsWith("/") && new URL(`http://localhost${path}`).pathname !== path) {
          req.headers[marker] = "1";
          req.rawHeaders.push(marker, "1");
        }
      }
      // Capture the original target before Nitro or Vite's Connect middleware.
      if (server.httpServer) server.httpServer.prependListener("request", recordNormalization);
      else server.middlewares.stack.unshift({
        route: "",
        handle(req: IncomingMessage, _res: ServerResponse, next: () => void) {
          recordNormalization(req);
          next();
        },
      });
      server.middlewares.use((req, _res, next) => {
        fillForwardedHeaders(req);
        next();
      });
    },
  };
}

/** Nitro's Vite middleware prepends its base URL to requests before dispatching. Give the
 * existing mount guard the original request instead, as in the production server. */
export function basePathDev(basePath: string): Plugin {
  return {
    name: "next-to-start:dev-base-path",
    apply: "serve",
    enforce: "pre",
    async configureServer(server) {
      if (!basePath) return;
      const { H3, toNodeHandler } = await import("nitro/h3");
      const nitro = server.environments["nitro"] as DevEnvironment & { dispatchFetch(request: Request): Promise<Response> };
      const handle = toNodeHandler(new H3().all("/**", event => nitro.dispatchFetch(event.req)));
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split(/[?#]/, 1)[0];
        if (!path || path === basePath || path.startsWith(`${basePath}/`) || /^\/@(?:vite|fs|id)\//.test(path)) return next();
        void Promise.resolve(handle(req, res)).catch((error: unknown) => setImmediate(next, error));
      });
    },
  };
}

export interface DevServerOptions {
  /** The app's directory: its package.json starts the dependency walk. */
  appDir: string;
  /** Modules vite.config replaces with another package (server-only): they have to go through Vite. */
  replacedModules: readonly string[];
  /** Packages using Next as a peer: Nitro has to resolve their next/* imports through Vite. */
  nextPeers?: readonly string[];
  /** Next.js's server externals (serverExternalPackages and its defaults), less transpilePackages. */
  serverExternals?: readonly string[];
}

export function devServer({ appDir, replacedModules, nextPeers = [], serverExternals = [] }: DevServerOptions): Plugin[] {
  let needsVite: string[] | undefined;
  return [
    {
      name: "next-to-start:dev-nitro-next-peers",
      apply: "serve",
      configEnvironment(name) {
        if (name !== "rsc" && name !== "nitro") return;
        // The RSC and Nitro dev module runners can hand an unlisted package to
        // Node, where a nested require("server-only") bypasses our alias.
        needsVite ??= packagesUsingReplacements(installedPackages(appDir), replacedModules);
        const noExternal = [...new Set(name === "nitro" ? [...nextPeers, ...needsVite] : needsVite)];
        if (noExternal.length) return { resolve: { noExternal } };
        return undefined;
      },
      configResolved(config) {
        if (needsVite?.length)
          config.logger.info(`[next-to-start] Dev packages that depend on remapped modules: ${needsVite.join(", ")}`);
      },
    },
    devServerExternals(appDir, serverExternals),
    ...commonJsOnNode(appDir, replacedModules),
    reexportPrebundledCommonJs(),
    clientReferencesFromPackageEntry(),
    workflowJsx(),
  ];
}

// Next.js loads serverExternalPackages with Node, wherever they're installed. vite.config keeps one
// external only if it resolves from the app's directory, since a built server imports it by name from
// there; one only a workspace package reaches (the fixture: packages/rehype-shiki -> @shikijs/twoslash ->
// twoslash, which pnpm links nowhere near the app) is bundled instead, which works. The dev server's
// module runner resolves an external from the module that imports it, so there every one the app's
// dependency graph installs stays with Node, as on Next.js: run through Vite's runner (RSC and SSR don't
// pre-bundle what their scan misses), twoslash's @typescript/vfs reads its ESM build, which calls require.
function devServerExternals(appDir: string, serverExternals: readonly string[]): Plugin {
  let external: string[] | undefined;
  return {
    name: "next-to-start:dev-server-externals",
    apply: "serve",
    configEnvironment(name) {
      if (name !== "rsc" && name !== "ssr" || !serverExternals.length) return undefined;
      external ??= ((installed) => serverExternals.filter((pkg) => installed.has(pkg)))(installedPackages(appDir));
      return external.length ? { resolve: { external } } : undefined;
    },
  };
}

/** Keep Flight's server and browser reference APIs in their matching Vite environments. */
export function actionReferenceEnvironments(file: string): Plugin {
  const normalized = file.split(nodePath.sep).join("/");
  return {
    name: "next-to-start:flight-action-references",
    enforce: "pre",
    transform(_code, id) {
      if (id.split("?")[0] !== normalized) return null;
      const suffix = this.environment.name === "rsc"
        ? "rsc"
        : this.environment.config.consumer === "client" ? "browser" : null;
      return suffix
        ? `export { registerActionReference, installActionCallback } from "./action-references.${suffix}";`
        : null;
    },
  };
}

/** Start's RSC adapter does not expose Flight's onError option on its render helpers. */
export function flightControlDigests(file: string): Plugin {
  return {
    name: "next-to-start:flight-control",
    enforce: "pre",
    transform(code, id) {
      if (this.environment.name !== "rsc" || (id.startsWith("\0") ? id.slice(1) : id) !== "virtual:tanstack-rsc-runtime") return null;
      const upstream = "export { renderToReadableStream,";
      if (!code.includes(upstream)) return null;
      return `${code.replace(upstream, "export {")}
import { renderToReadableStream as render } from "@vitejs/plugin-rsc/rsc";
import { flightErrorDigest } from ${JSON.stringify(file)};
export function renderToReadableStream(data, options) {
  return render(data, { ...options, onError(error) {
    const digest = flightErrorDigest(error);
    if (digest !== undefined) return digest;
    if (options?.onError) return options.onError(error);
    console.error(error);
  } });
}`;
    },
  };
}

type PackageJson = {
  name?: string;
  type?: string;
  main?: string;
  module?: string;
  exports?: unknown;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

function installedPackages(appDir: string): Map<string, { pkg: PackageJson; dir: string }[]> {
  const packages = new Map<string, { pkg: PackageJson; dir: string }[]>();
  const find = (name: string, from: string) => {
    for (let dir = from; ; dir = nodePath.dirname(dir)) {
      const candidate = nodePath.join(dir, "node_modules", name, "package.json");
      if (existsSync(candidate)) return candidate;
      if (nodePath.dirname(dir) === dir) return null;
    }
  };
  const visited = new Set<string>();
  const visit = (file: string) => {
    const dir = realpathSync(nodePath.dirname(file));
    if (visited.has(dir)) return;
    visited.add(dir);
    let pkg: PackageJson;
    try {
      pkg = JSON.parse(readFileSync(file, "utf8")) as PackageJson;
    } catch {
      return;
    }
    const workspace = !dir.includes(`${nodePath.sep}node_modules${nodePath.sep}`);
    if (pkg.name && !workspace) packages.set(pkg.name, [...(packages.get(pkg.name) ?? []), { pkg, dir }]);
    const deps = {
      ...pkg.dependencies,
      ...pkg.optionalDependencies,
      ...pkg.peerDependencies,
      ...(workspace ? pkg.devDependencies : {}),
    };
    for (const name of Object.keys(deps)) {
      const next = find(name, dir);
      if (next) visit(next);
    }
  };
  visit(nodePath.join(appDir, "package.json"));
  return packages;
}

function packagesUsingReplacements(packages: ReturnType<typeof installedPackages>, replacedModules: readonly string[]): string[] {
  if (!replacedModules.length) return [];
  const affected = new Set(replacedModules);
  // Grow the reverse closure to a fixed point so a dependency cycle cannot
  // hide an import of a marker (including through a nested installed copy).
  for (let grown = true; grown;) {
    grown = false;
    for (const [name, copies] of packages) {
      if (affected.has(name)) continue;
      if (copies.some(({ pkg }) => Object.keys({
        ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies,
      }).some(dep => affected.has(dep)))) {
        affected.add(name);
        grown = true;
      }
    }
  }
  return [...affected].filter(name => !replacedModules.includes(name)).sort();
}

type ExportNode = {
  type: string;
  start: number;
  end: number;
  exported?: { name?: string; value?: string } | null;
  source?: { value: string } | null;
  specifiers?: { exported: { name?: string; value?: string } }[];
  declaration?: {
    id?: { name: string } | null;
    declarations?: { id: { type: string; name?: string } }[];
  } | null;
};

const exportedName = (name: { name?: string; value?: string }) => name.name ?? name.value ?? "";

/** The names a module exports itself; null when an `export *` hides some and `stars` is "unknown". */
function exportNames(body: ExportNode[], stars: "unknown" | "skip"): Set<string> | null {
  const names = new Set<string>();
  for (const node of body) {
    if (node.type === "ExportDefaultDeclaration") names.add("default");
    if (node.type === "ExportAllDeclaration") {
      if (node.exported) names.add(exportedName(node.exported));
      else if (stars === "unknown") return null;
    }
    if (node.type !== "ExportNamedDeclaration") continue;
    for (const s of node.specifiers ?? []) names.add(exportedName(s.exported));
    if (node.declaration?.id) names.add(node.declaration.id.name);
    for (const d of node.declaration?.declarations ?? [])
      if (d.id.type === "Identifier" && d.id.name) names.add(d.id.name);
  }
  return names;
}

// plugin-rsc's CommonJS shim hoists a require() made inside a function to a top-level import, which
// runs the required module early: packages whose modules require each other (samlify's node-rsa,
// ioredis, ssh2) then read one another half-loaded and throw. Node runs CommonJS as written, so the
// server loads packages whose Node entries are CommonJS out of process-level Node's native loader,
// including ones that also ship a separate bundler build. Not those that use React, Preact or Next.js, themselves or through their
// dependencies: Node's copy of React isn't the one the page renders with, and next/* resolves to the
// app's stand-ins only through Vite.
function commonJsOnNode(appDir: string, replacedModules: readonly string[]): Plugin[] {
  // Node's namespace for a CommonJS module has a "module.exports" key since Node 23, so plugin-rsc's
  // interop (in CommonJS that stays in Vite and requires one of these) hands over the namespace, and
  // TypeScript's __importDefault wraps it again. It reads module.exports when Node provides it.
  const interop = "function __cjs_interop__(m) {";
  return [
    {
      name: "next-to-start:dev-commonjs-on-node",
      apply: "serve",
      configEnvironment(name) {
        if (name === "ssr")
          return { resolve: { external: commonJsOnlyPackages(appDir, replacedModules) } };
        return undefined;
      },
    },
    {
      name: "next-to-start:dev-commonjs-interop",
      apply: "serve",
      enforce: "post",
      applyToEnvironment: (environment) => environment.config.consumer === "server",
      transform(code, id) {
        if (!id.includes("/node_modules/") || !code.includes(interop)) return null;
        return code.replace(
          interop,
          `${interop}if (m && typeof m === "object" && "module.exports" in m) return m["module.exports"];`,
        );
      },
    },
  ];
}

/** Installed dependencies whose Node-facing entries are CommonJS and safe outside Vite's module runner. */
export function commonJsOnlyPackages(appDir: string, replacedModules: readonly string[] = []): string[] {
  const usesUi = (name: string) =>
    /^(react|react-dom|preact|next)$/.test(name) || /(^|[/-])(react|preact)([/.-]|$)/.test(name);
  // Follow Node's own import conditions, in the package's order. In particular,
  // "module" might be an alternate bundler build, while the actual Node entry
  // (which a CommonJS dependency can import) still has CommonJS cycles.
  const exportTarget = (value: unknown, mode: "import" | "require"): string | null | undefined => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return null;
    if (!value || typeof value !== "object") return null;
    const map = value as Record<string, unknown>;
    for (const [condition, target] of Object.entries(map)) {
      if (condition === "node" || condition === "node-addons" || condition === "module-sync" || condition === mode || condition === "default") {
        const entry = exportTarget(target, mode);
        if (entry !== undefined) return entry;
      }
    }
    return undefined;
  };
  const syntax = new Map<string, boolean>();
  const entryIsCommonJs = (entry: string, dir: string, legacy = false) => {
    if (entry.includes("*")) return false; // Can't check what a wildcard subpath would resolve to.
    if (!legacy && !entry.startsWith("./")) return false;
    try {
      const path = nodePath.resolve(dir, entry);
      const file = legacy ? createRequire(nodePath.join(dir, "package.json")).resolve(path) : path;
      if (!file.startsWith(dir + nodePath.sep) || !existsSync(file)) return false;
      if (file.endsWith(".cjs") || file.endsWith(".json")) return true;
      if (!file.endsWith(".js")) return false;
      for (let up = nodePath.dirname(file); up === dir || up.startsWith(dir + nodePath.sep); up = nodePath.dirname(up)) {
        const json = nodePath.join(up, "package.json");
        if (!existsSync(json)) continue;
        const { type } = JSON.parse(readFileSync(json, "utf8")) as PackageJson;
        if (type === "module") return false;
        if (type === "commonjs") return true;
        break;
      }
      // Some dual packages ship actual ESM as untyped .js in the `import`
      // branch. A CommonJS `main` or `require` branch says nothing about that
      // entry. Use Vite's parser on a CommonJS wrapper, not V8 compilation:
      // the wrapper also catches lexical redeclarations of Node's CJS bindings.
      const cached = syntax.get(file);
      if (cached !== undefined) return cached;
      try {
        const source = readFileSync(file, "utf8").replace(/^\uFEFF?#![^\n]*/, "");
        const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${source}\n})`;
        const commonJs = parseSync(file, wrapped, { sourceType: "commonjs", showSemanticErrors: true }).errors.length === 0;
        syntax.set(file, commonJs);
        return commonJs;
      } catch {
        syntax.set(file, false);
      }
    } catch {
      // A target we couldn't establish as CommonJS stays with Vite.
    }
    return false;
  };
  const nodeEntriesAreCommonJs = (pkg: PackageJson, dir: string) => {
    // Without exports a bundler's module entry is already unambiguously picked
    // over main; don't change it. With exports, verify all Node-facing subpaths.
    if (pkg.exports === undefined) return !pkg.module && entryIsCommonJs(pkg.main ?? "index.js", dir, true);
    if (pkg.exports === null) return false;
    const table = pkg.exports as Record<string, unknown>;
    const paths = typeof table === "object" && Object.keys(table).some((key) => key.startsWith("."))
      ? Object.values(table)
      : [pkg.exports];
    return paths.every((value) => {
      const imported = exportTarget(value, "import");
      const required = exportTarget(value, "require");
      // Vite hands SSR imports to Node's import loader, not createRequire.
      // A require-only root can't safely be externalized by package name.
      return typeof imported === "string" && entryIsCommonJs(imported, dir) &&
        (required === undefined || typeof required === "string" && entryIsCommonJs(required, dir));
    });
  };
  // A package that exports something else under react-server (server-only) needs Vite's conditions.
  const conditional = (pkg: PackageJson) => JSON.stringify(pkg.exports ?? null).includes('"react-server"');

  const packages = installedPackages(appDir);
  const usesReplacement = new Set([...replacedModules, ...packagesUsingReplacements(packages, replacedModules)]);

  const tainted = new Map<string, boolean>();
  const isTainted = (name: string, seen = new Set<string>()): boolean => {
    const known = tainted.get(name);
    if (known !== undefined) return known;
    if (usesUi(name)) return true;
    const copies = packages.get(name);
    if (!copies || seen.has(name)) return false;
    seen.add(name);
    // devDependencies too: a package that builds a React entry (posthog-js/react) lists React there.
    const result = copies.some(
      ({ pkg }) =>
        Object.keys({ ...pkg.peerDependencies, ...pkg.devDependencies }).some(usesUi) ||
        Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies }).some((dep) => isTainted(dep, seen)),
    );
    tainted.set(name, result);
    return result;
  };
  // By name, as Vite decides: every installed copy has to qualify.
  return [...packages.entries()]
    .filter(
      ([name, copies]) =>
        !usesReplacement.has(name) &&
        copies.every(({ pkg, dir }) => nodeEntriesAreCommonJs(pkg, dir) && !conditional(pkg)) &&
        !isTainted(name),
    )
    .map(([name]) => name);
}

// The server pre-bundles React as CommonJS, and Vite can't re-export a CommonJS module's names from
// `export * from "react"` (it warns "Unable to interop"): an ESM package that re-exports React that way
// (@assistant-ui/tap's react-shim) loses them, and `memo` is undefined. Spelled out as named
// re-exports, they go through Vite's CommonJS interop.
function reexportPrebundledCommonJs(): Plugin {
  const keys = new Map<string, string[] | null>();
  const namesOf = (spec: string, importer: string) => {
    const key = `${spec}\0${nodePath.dirname(importer)}`;
    if (!keys.has(key)) {
      try {
        const mod = createRequire(importer)(spec) as Record<string, unknown>;
        keys.set(key, Object.keys(mod).filter((name) => name !== "default" && /^[A-Za-z_$][\w$]*$/.test(name)));
      } catch {
        keys.set(key, null);
      }
    }
    return keys.get(key);
  };
  return {
    name: "next-to-start:dev-reexport-prebundled-commonjs",
    apply: "serve",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      if (!id.includes("/node_modules/") || !code.includes("export *")) return null;
      const prebundled = new Set(this.environment.config.optimizeDeps.include ?? []);
      const file = id.split("?")[0] ?? id;
      const body = (this.parse(code) as unknown as { body: ExportNode[] }).body;
      const stars = body.filter(
        (node) => node.type === "ExportAllDeclaration" && !node.exported && node.source && prebundled.has(node.source.value),
      );
      if (!stars.length) return null;
      // A module's own exports win over `export *`; repeating them as named re-exports would clash.
      const own = exportNames(body, "skip") ?? new Set<string>();
      own.add("default");
      let out = code;
      for (const node of [...stars].reverse()) {
        const spec = node.source?.value;
        if (!spec) continue;
        const names = namesOf(spec, file)?.filter((name) => !own.has(name));
        if (!names?.length) continue;
        for (const name of names) own.add(name);
        out = `${out.slice(0, node.start)}export { ${names.join(", ")} } from ${JSON.stringify(spec)};${out.slice(node.end)}`;
      }
      return out === code ? null : out;
    },
  };
}

// A server component that imports a package whose "use client" modules sit behind its entry
// (@tanstack/react-query's HydrationBoundary, next-intl's NextIntlClientProvider) makes the browser load
// those modules on their own, beside the copy of the package Vite pre-bundled for the rest of the page:
// two React contexts, so HydrationBoundary finds no QueryClient and useTranslations no provider. Each
// export the package's entry also has comes from the entry, under the name the entry gives it (next-intl's
// entry re-exports the module's default as NextIntlClientProvider, through `export { … } from` and
// `export *` within the package).
const clientInServerPackage = "\0virtual:vite-rsc/client-in-server-package-proxy/";
/** The browser's entry module of the package at `root` (its "." export under browser conditions), or null. */
function packageEntry(root: string, mode: "development" | "production"): string | null {
  let pkg: PackageJson & { browser?: unknown };
  try {
    pkg = JSON.parse(readFileSync(nodePath.join(root, "package.json"), "utf8")) as PackageJson & { browser?: unknown };
  } catch {
    return null;
  }
  const conditions = new Set(["browser", "import", "module", "default", mode]);
  const pick = (value: unknown): string | null => {
    if (typeof value === "string") return value;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    for (const [condition, target] of Object.entries(value as Record<string, unknown>)) {
      if (!conditions.has(condition)) continue;
      const found = pick(target);
      if (found) return found;
    }
    return null;
  };
  const exports = pkg.exports;
  const main = exports && typeof exports === "object" && !Array.isArray(exports) && "." in exports ? (exports as Record<string, unknown>)["."] : exports;
  const entry = exports === undefined ? pkg.module ?? (typeof pkg.browser === "string" ? pkg.browser : undefined) ?? pkg.main ?? "index.js" : pick(main);
  if (!entry) return null;
  const file = nodePath.resolve(root, entry);
  return file.startsWith(root) && existsSync(file) ? file : null;
}
type ExportSpecifierNode = { local?: { name?: string; value?: string }; exported: { name?: string; value?: string } };
function clientReferencesFromPackageEntry(): Plugin {
  return {
    name: "next-to-start:dev-client-references-from-package-entry",
    apply: "serve",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "client",
    async load(id) {
      if (!id.startsWith(clientInServerPackage)) return null;
      const file = decodeURIComponent(id.slice(clientInServerPackage.length));
      const pkg = /\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(file)?.[1];
      if (!pkg || !existsSync(file)) return null;
      const entry = await this.resolve(pkg, file);
      const entryFile = entry && !entry.external ? entry.id.replace(/\?.*$/, "") : null;
      if (!entryFile || !existsSync(entryFile)) return null;
      const packageRoot = file.slice(0, file.indexOf(`/node_modules/${pkg}/`) + `/node_modules/${pkg}/`.length);
      const bodyOf = (path: string) => (this.parse(readFileSync(path, "utf8")) as unknown as { body: (ExportNode & { specifiers?: ExportSpecifierNode[] })[] }).body;
      // Where each export of a module comes from: the module and its name there, through relative re-exports in the package.
      const origins = new Map<string, Map<string, string>>();
      const originsOf = async (path: string, depth: number): Promise<Map<string, string>> => {
        const known = origins.get(path);
        if (known) return known;
        const out = new Map<string, string>();
        origins.set(path, out);
        const key = (module: string, name: string) => `${module}\0${name}`;
        for (const node of bodyOf(path)) {
          const source = node.source?.value;
          const target = source?.startsWith(".") && depth < 6 ? await this.resolve(source, path) : null;
          const targetFile = target && !target.external ? target.id.replace(/\?.*$/, "") : null;
          const inPackage = targetFile?.startsWith(packageRoot) && existsSync(targetFile) ? targetFile : null;
          if (node.type === "ExportAllDeclaration" && !node.exported && inPackage) {
            for (const [name, origin] of await originsOf(inPackage, depth + 1)) if (name !== "default" && !out.has(name)) out.set(name, origin);
          } else if (node.type === "ExportNamedDeclaration" && source) {
            for (const s of node.specifiers ?? []) {
              const local = exportedName(s.local ?? s.exported);
              out.set(exportedName(s.exported), inPackage ? (await originsOf(inPackage, depth + 1)).get(local) ?? key(inPackage, local) : key(source, local));
            }
          } else {
            for (const name of exportNames([node], "skip") ?? []) out.set(name, key(path, name));
          }
        }
        return out;
      };
      const own = exportNames(bodyOf(file), "unknown");
      if (!own) return null;
      const fromModule = await originsOf(file, 0);
      // The entry Vite resolved may be its pre-bundled copy; the package's own entry module has the re-exports.
      const sourceEntry = packageEntry(packageRoot, this.environment.config.mode === "production" ? "production" : "development");
      const byOrigin = new Map<string, string>();
      if (sourceEntry) for (const [name, origin] of await originsOf(sourceEntry, 0)) if (!byOrigin.has(origin)) byOrigin.set(origin, name);
      const shared = exportNames(bodyOf(entryFile), "skip") ?? new Set<string>();
      const viaEntry: string[] = [];
      const rest: string[] = [];
      for (const name of own) {
        const entryName = byOrigin.get(fromModule.get(name) ?? "") ?? (shared.has(name) ? name : undefined);
        if (entryName) viaEntry.push(entryName === name ? name : `${entryName} as ${name}`);
        else rest.push(name);
      }
      if (!viaEntry.length) return null;
      return [
        `export { ${viaEntry.join(", ")} } from ${JSON.stringify(pkg)};`,
        ...(rest.length ? [`export { ${rest.join(", ")} } from ${JSON.stringify(file)};`] : []),
      ].join("\n");
    },
  };
}

// The Workflow SDK bundles steps and workflows into .nitro/workflow/*.mjs with JSX preserved, for the
// host bundler to compile. The build does; the dev server compiles JSX only in .jsx and .tsx files, so a
// step that renders JSX (an email template) fails to parse there.
function workflowJsx(): Plugin {
  return {
    name: "next-to-start:dev-workflow-jsx",
    apply: "serve",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    async transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (!/\/\.nitro\/workflow\/[^/]+\.mjs$/.test(file)) return null;
      const { transformWithOxc } = await import("vite");
      const result = await transformWithOxc(code, file, { lang: "jsx", jsx: { runtime: "automatic", development: true } });
      return result.map ? { code: result.code, map: result.map } : { code: result.code };
    },
  };
}
