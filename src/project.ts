import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { parse, type SgNode } from "codemod/ast-grep";
import type { Project as RouterProject, RouterConfig } from "@jssg-models/tanstack-router";
import { stringValue } from "./bindings.ts";

/** The Start packages, one per UI library. `@tanstack/start` is the React package of the vinxi era (to 1.120). */
export const ADAPTERS = {
  react: "@tanstack/react-start",
  solid: "@tanstack/solid-start",
  vue: "@tanstack/vue-start",
} as const;
export type Adapter = keyof typeof ADAPTERS;
const LEGACY = "@tanstack/start";
const MAJORS: Record<Adapter, number[]> = { react: [1], solid: [1, 2], vue: [1] };
const ROUTER_PACKAGES: Record<Adapter, string> = {
  react: "@tanstack/react-router",
  solid: "@tanstack/solid-router",
  vue: "@tanstack/vue-router",
};

/**
 * Start 1.x changed its app structure twice inside the major:
 * - `vinxi` (to 1.120): `app.config.ts`, an `app/` directory, `createAPIFileRoute`.
 * - `vite-beta` (1.121 to 1.131): the Vite plugin, `src/`, `createServerFileRoute`.
 * - `v1` (1.132 on, and solid-start 2.x): server handlers in `createFileRoute`, `getRouter`, `start.ts`.
 */
export type Era = "vinxi" | "vite-beta" | "v1";

/** The API shapes the installed version expects, for codemods that write Start code. */
export interface StartApis {
  serverRoutes: "createAPIFileRoute" | "createServerFileRoute" | "server.handlers";
  /** The builder method a server function or middleware takes its validator with. */
  validator: "validator" | "inputValidator";
  /** What `createMiddleware()` makes without a `type`: function middleware to 1.131, request middleware from 1.132. */
  middlewareDefault: "function" | "request";
}

export interface StartEntries {
  router: string | null;
  start: string | null;
  client: string | null;
  server: string | null;
}

export interface StartProject {
  /** The package's directory, relative to the target (`.` for the root). */
  dir: string;
  adapter: Adapter;
  /** The Start package, e.g. `@tanstack/react-start`. */
  packageName: string;
  /** The version found: installed, else the declared range's minimum. */
  version: string;
  major: number;
  era: Era;
  apis: StartApis;
  /** The app's source directory, relative to the target (`src`, or `app` in the vinxi era). */
  srcDirectory: string;
  /** Where the options came from: a bundler or app config, or the defaults. */
  configSource: string;
  /** The entry files that exist, relative to the target. */
  entries: StartEntries;
  /** Router generator options, relative to the package, for `tanstackRouter({ config })`. */
  routerConfig: Omit<RouterConfig, "virtualRouteConfig">;
  /** The project as the Router model's `generateRouteTrees()` takes it, with Start's generator options. */
  router: RouterProject;
}

export interface ProjectOptions {
  /** Force a major instead of reading the manifest. */
  version?: number;
}

export function joinPath(dir: string, path: string): string {
  const parts = (dir === "." ? [] : dir.split("/")).concat(path.split("/"));
  const out: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

/** `path` relative to `dir` (both target-relative), with a leading `./`. */
function relativeTo(dir: string, path: string): string {
  if (dir === ".") return `./${path}`;
  return path.startsWith(dir + "/") ? `./${path.slice(dir.length + 1)}` : `./${path}`;
}

export function contains(dir: string, path: string): boolean {
  return dir === "." || path === dir || path.startsWith(dir + "/");
}

function parseVersion(version: string): [number, number, number] {
  const [major, minor, patch] = version.split(/[.-]/).map((n) => Number(n));
  return [major ?? NaN, minor ?? 0, patch ?? 0];
}

export function eraOf(packageName: string, version: string): Era {
  if (packageName === LEGACY) return "vinxi";
  const [major, minor] = parseVersion(version);
  if (major >= 2) return "v1";
  if (minor < 121) return "vinxi";
  if (minor < 132) return "vite-beta";
  return "v1";
}

/** `.inputValidator()` from 1.132; `.validator()` again from 1.170.15 (and `inputValidator` gone at 1.170.37). */
export function apisOf(era: Era, version: string): StartApis {
  const [major, minor, patch] = parseVersion(version);
  const serverRoutes = era === "vinxi" ? "createAPIFileRoute" : era === "vite-beta" ? "createServerFileRoute" : "server.handlers";
  const renamedBack = major >= 2 || minor > 170 || (minor === 170 && patch >= 15);
  return {
    serverRoutes,
    validator: era === "v1" && !renamedBack ? "inputValidator" : "validator",
    middlewareDefault: era === "v1" ? "request" : "function",
  };
}

// --- reading the Start options in a bundler or app config ---------------------------------

type Values = Record<string, unknown>;

function literal(node: SgNode): { ok: true; value: unknown } | { ok: false } {
  switch (node.kind()) {
    case "string":
    case "template_string": {
      const v = stringValue(node);
      return v === null ? { ok: false } : { ok: true, value: v };
    }
    case "true":
      return { ok: true, value: true };
    case "false":
      return { ok: true, value: false };
    case "number":
      return { ok: true, value: Number(node.text()) };
    case "array": {
      const items: unknown[] = [];
      for (const child of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        const v = literal(child);
        if (!v.ok) return v;
        items.push(v.value);
      }
      return { ok: true, value: items };
    }
    case "object": {
      const read = readObject(node);
      return { ok: true, value: read.values };
    }
    default:
      return { ok: false };
  }
}

/** Literal values of an object, and the dotted keys whose values are code. */
function readObject(object: SgNode, prefix = ""): { values: Values; unreadable: string[] } {
  const values: Values = {};
  const unreadable: string[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const keyNode = child.field("key");
      const value = child.field("value");
      if (!keyNode || !value) continue;
      const key = keyNode.kind() === "string" ? keyNode.text().slice(1, -1) : keyNode.text();
      if (value.kind() === "object") {
        const inner = readObject(value, `${prefix}${key}.`);
        values[key] = inner.values;
        unreadable.push(...inner.unreadable);
        continue;
      }
      const v = literal(value);
      if (v.ok) values[key] = v.value;
      else unreadable.push(prefix + key);
    } else if (child.kind() === "shorthand_property_identifier") {
      unreadable.push(prefix + child.text());
    } else if (child.kind() === "spread_element") {
      unreadable.push(prefix + "...");
    }
  }
  return { values, unreadable };
}

const BUNDLER_CONFIGS = ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs", "rsbuild.config.ts", "rsbuild.config.mjs"];
const APP_CONFIGS = ["app.config.ts", "app.config.js", "app.config.mjs"];

/** The options object passed to Start's plugin (or `defineConfig` in the vinxi era), found by import binding. */
function startOptions(dir: string, era: Era): { file: string; values: Values; unreadable: string[] } | null {
  const vinxi = era === "vinxi";
  const modules = new Set(
    [...Object.values(ADAPTERS), LEGACY].flatMap((p) => (vinxi ? [`${p}/config`] : [`${p}/plugin/vite`, `${p}/plugin/rsbuild`, `${p}/plugin`])),
  );
  const names = vinxi ? new Set(["defineConfig"]) : new Set(["tanstackStart", "TanStackStartVitePlugin", "tanstackStartRsbuild", "default"]);
  for (const name of vinxi ? APP_CONFIGS : BUNDLER_CONFIGS) {
    const path = joinPath(dir, name);
    if (!files.exists(path)) continue;
    const root = parse({ text: files.read(path), path }).root();
    const locals = new Set<string>();
    for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
      if (!modules.has(imp.field("source")?.text().slice(1, -1) ?? "")) continue;
      for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
        const imported = spec.field("name")?.text();
        if (imported && names.has(imported)) locals.add(spec.field("alias")?.text() ?? imported);
      }
      const clause = imp.find({ rule: { kind: "import_clause" } });
      const def = clause?.children().find((c) => c.kind() === "identifier");
      if (def) locals.add(def.text());
    }
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function");
      if (callee?.kind() !== "identifier" || !locals.has(callee.text())) continue;
      const arg = call.field("arguments")?.children().find((c) => c.isNamed());
      if (!arg) return { file: path, values: {}, unreadable: [] };
      if (arg.kind() !== "object") return { file: path, values: {}, unreadable: ["(options)"] };
      return { file: path, ...readObject(arg) };
    }
  }
  return null;
}

function str(values: Values, key: string): string | undefined {
  const v = values[key];
  return typeof v === "string" ? v : undefined;
}

function obj(values: Values, key: string): Values {
  const v = values[key];
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Values) : {};
}

const ROUTER_KEYS = ["quoteStyle", "semicolons", "indexToken", "routeToken", "routeFileIgnorePrefix", "routeFilePrefix", "routeFileIgnorePattern", "disableTypes", "addExtensions", "routeTreeFileHeader", "routeTreeFileFooter", "autoCodeSplitting", "enableRouteTreeFormatting", "virtualRouteConfig"] as const;

/** The first of `base` with one of the extensions Start resolves, relative to the target. */
function resolveEntry(srcDirectory: string, base: string): string | null {
  const stem = joinPath(srcDirectory, base.replace(/\.(m?[jt]sx?)$/, ""));
  const explicit = /\.(m?[jt]sx?)$/.test(base) ? [joinPath(srcDirectory, base)] : [];
  for (const candidate of [...explicit, ...[".ts", ".js", ".mts", ".mjs", ".tsx", ".jsx"].map((ext) => stem + ext)]) {
    if (files.exists(candidate)) return candidate;
  }
  return null;
}

/** The text after `export const routeTree = ...;` in an existing tree: Start's footer and the app's own. */
function footerOf(tree: string): string[] | null {
  if (!files.exists(tree)) return null;
  const text = files.read(tree);
  const root = parse({ text, path: tree }).root();
  const declarator = root.findAll({ rule: { kind: "variable_declarator" } }).find((d) => d.field("name")?.text() === "routeTree");
  const decl = declarator?.parent();
  const statement = decl?.parent()?.kind() === "export_statement" ? decl.parent()! : decl;
  if (!statement) return null;
  const rest = text.slice(statement.range().end.index).replace(/^\s*;?\s*\n/, "").trimEnd();
  return rest ? [rest] : [];
}

/** Start's own footer, as the current Start writes it, for a tree that doesn't exist yet. */
function startFooter(adapter: Adapter, tree: string, entries: StartEntries): string[] {
  const from = (file: string) => {
    const treeDir = tree.split("/").slice(0, -1);
    const parts = file.split("/");
    let i = 0;
    while (i < treeDir.length && treeDir[i] === parts[i]) i++;
    const up = treeDir.length - i;
    const rel = [...Array(up).fill(".."), ...parts.slice(i)].join("/");
    return up ? rel : `./${rel}`;
  };
  if (!entries.router) return [];
  const lines = [`import type { getRouter } from '${from(entries.router)}'`];
  lines.push(entries.start ? `import type { startInstance } from '${from(entries.start)}'` : `import type { createStart } from '@tanstack/${adapter}-start'`);
  lines.push(`declare module '@tanstack/${adapter}-start' {\n  interface Register {\n    ssr: true\n    router: Awaited<ReturnType<typeof getRouter>>`);
  if (entries.start) lines.push(`    config: Awaited<ReturnType<typeof startInstance.getOptions>>`);
  lines.push(`  }\n}`);
  return [lines.join("\n")];
}

function projectAt(pkg: NonNullable<ReturnType<ReturnType<typeof dependencies>["packageOf"]>>, options: ProjectOptions): StartProject | null {
  const candidates: [Adapter, string][] = [...(Object.entries(ADAPTERS) as [Adapter, string][]), ["react", LEGACY]];
  for (const [adapter, packageName] of candidates) {
    const decl = pkg.declaration(packageName);
    if (!decl) continue;
    const version = decl.installed()?.version ?? decl.minVersion() ?? "";
    const major = options.version ?? parseVersion(version)[0];
    if (!MAJORS[adapter].includes(major)) {
      throw new Error(
        `${pkg.manifest}: ${packageName} ${version || "(no version)"} is major ${Number.isNaN(major) ? "unknown" : major}; tanstackStart() covers ${MAJORS[adapter].join(", ")} for ${packageName}. Pass { version } to force one.`,
      );
    }
    const effective = options.version !== undefined && parseVersion(version)[0] !== options.version ? `${options.version}.999.0` : version;
    const era = eraOf(packageName, effective);
    const dir = pkg.dir;
    const found = startOptions(dir, era);
    const values = found?.values ?? {};
    const unreadable = found?.unreadable ?? [];
    const configSource = found?.file ?? "defaults";

    let srcDirectory: string;
    let routesDirectory: string;
    let generatedRouteTree: string;
    let router: Values;
    const entryOptions = { router: undefined as string | undefined, start: undefined as string | undefined, client: undefined as string | undefined, server: undefined as string | undefined };
    const blocked = (keys: string[]) => {
      const bad = keys.find((k) => unreadable.includes(k) || unreadable.includes("(options)"));
      if (bad) throw new Error(`${configSource}: Start's '${bad}' isn't a literal, so the model can't tell where the app is. Write it as a string.`);
    };
    if (era === "v1") {
      blocked(["srcDirectory", "router.routesDirectory", "router.generatedRouteTree"]);
      srcDirectory = joinPath(dir, str(values, "srcDirectory") ?? "src");
      router = obj(values, "router");
      routesDirectory = joinPath(srcDirectory, str(router, "routesDirectory") ?? "routes");
      generatedRouteTree = joinPath(srcDirectory, str(router, "generatedRouteTree") ?? "routeTree.gen.ts");
      entryOptions.router = str(router, "entry");
      entryOptions.start = str(obj(values, "start"), "entry");
      entryOptions.client = str(obj(values, "client"), "entry");
      entryOptions.server = str(obj(values, "server"), "entry");
    } else {
      // vite-beta and vinxi keep router options under `tsr`, with directories relative to the package.
      router = obj(values, "tsr");
      const srcKey = era === "vinxi" ? "appDirectory" : "srcDirectory";
      blocked([`tsr.${srcKey}`, "tsr.routesDirectory", "tsr.generatedRouteTree"]);
      srcDirectory = joinPath(dir, str(router, srcKey) ?? (era === "vinxi" ? "app" : "src"));
      routesDirectory = str(router, "routesDirectory") ? joinPath(dir, str(router, "routesDirectory")!) : joinPath(srcDirectory, "routes");
      generatedRouteTree = str(router, "generatedRouteTree") ? joinPath(dir, str(router, "generatedRouteTree")!) : joinPath(srcDirectory, "routeTree.gen.ts");
      entryOptions.client = str(obj(values, "client"), "entry");
      entryOptions.server = str(obj(values, "server"), "entry");
    }
    const entries: StartEntries = {
      router: resolveEntry(srcDirectory, entryOptions.router ?? "router"),
      start: era === "v1" ? resolveEntry(srcDirectory, entryOptions.start ?? "start") : null,
      client: resolveEntry(srcDirectory, entryOptions.client ?? "client"),
      server: resolveEntry(srcDirectory, entryOptions.server ?? (era === "vinxi" ? "ssr" : "server")),
    };
    const routerConfig: StartProject["routerConfig"] = {
      routesDirectory: relativeTo(dir, routesDirectory),
      generatedRouteTree: relativeTo(dir, generatedRouteTree),
      quoteStyle: router.quoteStyle === "double" ? "double" : "single",
      semicolons: router.semicolons === true,
      indexToken: str(router, "indexToken") ?? "index",
      routeToken: str(router, "routeToken") ?? "route",
      routeFileIgnorePrefix: str(router, "routeFileIgnorePrefix") ?? "-",
      routeFilePrefix: str(router, "routeFilePrefix") ?? "",
    };
    // What `tsr generate` needs to write the tree Start's plugin would: its options,
    // the framework target, and the footer (kept from the current tree, or Start's).
    const generatorOptions: Values = {};
    for (const key of ROUTER_KEYS) if (router[key] !== undefined) generatorOptions[key] = router[key];
    Object.assign(generatorOptions, {
      routesDirectory: routerConfig.routesDirectory,
      generatedRouteTree: routerConfig.generatedRouteTree,
      target: adapter,
      routeTreeFileFooter: footerOf(generatedRouteTree) ?? (era === "v1" ? startFooter(adapter, generatedRouteTree, entries) : []),
    });
    const routerDecl = pkg.declaration(ROUTER_PACKAGES[adapter]);
    const routerVersion = routerDecl?.installed()?.version ?? routerDecl?.minVersion() ?? "1";
    const prefix = era === "v1" ? "router." : "tsr.";
    return {
      dir, adapter, packageName, version, major, era, apis: apisOf(era, effective), srcDirectory, configSource, entries, routerConfig,
      router: {
        dir,
        adapter,
        packageName: ROUTER_PACKAGES[adapter],
        major: Number(routerVersion.split(".")[0]),
        config: { ...routerConfig, routesDirectory, generatedRouteTree, virtualRouteConfig: router.virtualRouteConfig !== undefined || unreadable.includes(`${prefix}virtualRouteConfig`) },
        configSource,
        bundlerOptions: generatorOptions,
        unreadableOptions: unreadable.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
        hasCli: !!pkg.declaration("@tanstack/router-cli"),
      },
    };
  }
  return null;
}

/** Every package in the target that declares a TanStack Start adapter, deepest first. */
export function findStartProjects(options: ProjectOptions = {}): StartProject[] {
  const out: StartProject[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const project = projectAt(pkg, options);
    if (project) out.push(project);
  }
  return out.sort((a, b) => b.dir.length - a.dir.length);
}
