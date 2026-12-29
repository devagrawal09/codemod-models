import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { parse, type SgNode } from "codemod/ast-grep";
import type { RouterAdapter } from "./adapter.ts";

/** This model is TanStack Router 1. */
const MAJOR = 1;

/** Packages whose `tanstackRouter()` / `TanStackRouterVite()` take the generator's options. */
const PLUGIN_MODULES = [
  "@tanstack/router-plugin/vite",
  "@tanstack/router-plugin/rspack",
  "@tanstack/router-plugin/webpack",
  "@tanstack/router-plugin/esbuild",
  "@tanstack/router-vite-plugin",
] as const;
const PLUGIN_EXPORTS = new Set(["tanstackRouter", "TanStackRouterVite", "TanStackRouterRspack", "TanStackRouterWebpack", "TanStackRouterEsbuild", "default"]);

const BUNDLER_CONFIGS = ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs", "rsbuild.config.ts", "rspack.config.ts", "webpack.config.ts"];

/** The generator options a codemod needs. Paths are relative to the target. */
export interface RouterConfig {
  routesDirectory: string;
  generatedRouteTree: string;
  quoteStyle: "single" | "double";
  semicolons: boolean;
  indexToken: string;
  routeToken: string;
  routeFileIgnorePrefix: string;
  routeFilePrefix: string;
  /** Set when routes are declared with virtual file routes: not supported here. */
  virtualRouteConfig: boolean;
}

export interface Project {
  /** The package's directory, relative to the target (`.` for the root). */
  dir: string;
  /** The adapter the package declares: its UI library's build of the router. */
  adapter: RouterAdapter;
  /** The adapter's package, which the app imports the router's API from. */
  packageName: string;
  major: number;
  config: RouterConfig;
  /** Where the config came from: a tsr.config.json, a bundler config, the caller, or the defaults. */
  configSource: string;
  /** Options found in a bundler config, as written, for `tsr generate` (which reads only tsr.config.json). */
  bundlerOptions: Record<string, unknown> | null;
  /** Bundler option keys whose values aren't literals, so `tsr generate` can't be given them. */
  unreadableOptions: string[];
  /** Whether the package declares `@tanstack/router-cli`. */
  hasCli: boolean;
}

export interface ProjectOptions {
  /** The adapters to look for, from the adapter models: a package that declares one of their packages is a project. */
  adapters: readonly RouterAdapter[];
  /** `false` reads a package whatever major its manifest declares (a migration writing into files whose manifest still names another major). */
  checkVersion?: boolean;
  /** Generator options to use instead of tsr.config.json or the bundler's (TanStack Start passes its own). */
  config?: Partial<Omit<RouterConfig, "virtualRouteConfig">>;
}

const DEFAULTS = {
  routesDirectory: "./src/routes",
  generatedRouteTree: "./src/routeTree.gen.ts",
  quoteStyle: "single",
  semicolons: false,
  indexToken: "index",
  routeToken: "route",
  routeFileIgnorePrefix: "-",
  routeFilePrefix: "",
} as const;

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

function detectAdapter(pkg: ReturnType<ReturnType<typeof dependencies>["packageOf"]>, adapters: readonly RouterAdapter[], checkVersion: boolean) {
  if (!pkg) return null;
  for (const adapter of adapters) {
    const name = adapter.packageName;
    const decl = pkg.declaration(name);
    if (!decl) continue;
    const found = decl.installed()?.version ?? decl.minVersion() ?? "";
    const declared = Number(found.split(".")[0]);
    if (checkVersion && declared !== MAJOR) {
      throw new Error(
        `${pkg.manifest}: ${name} ${found || "(no version)"} is major ${Number.isNaN(declared) ? "unknown" : declared}; tanstackRouter() reads TanStack Router ${MAJOR}. Pass { checkVersion: false } to read it anyway.`,
      );
    }
    return { adapter, packageName: name, major: MAJOR, hasCli: !!pkg.declaration("@tanstack/router-cli") };
  }
  return null;
}

function literalValue(node: SgNode): { ok: true; value: unknown } | { ok: false } {
  switch (node.kind()) {
    case "string":
      return { ok: true, value: node.text().slice(1, -1) };
    case "true":
      return { ok: true, value: true };
    case "false":
      return { ok: true, value: false };
    case "number":
      return { ok: true, value: Number(node.text()) };
    case "array": {
      const items: unknown[] = [];
      for (const child of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        const v = literalValue(child);
        if (!v.ok) return v;
        items.push(v.value);
      }
      return { ok: true, value: items };
    }
    case "object": {
      const read = readObject(node);
      return read.unreadable.length ? { ok: false } : { ok: true, value: read.values };
    }
    default:
      return { ok: false };
  }
}

function keyText(pair: SgNode): string | null {
  const key = pair.field("key");
  if (!key) return null;
  return key.kind() === "string" ? key.text().slice(1, -1) : key.text();
}

function readObject(object: SgNode) {
  const values: Record<string, unknown> = {};
  const unreadable: string[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const key = keyText(child);
      const value = child.field("value");
      if (!key || !value) continue;
      const v = literalValue(value);
      if (v.ok) values[key] = v.value;
      else unreadable.push(key);
    } else if (child.kind() === "shorthand_property_identifier") {
      unreadable.push(child.text());
    } else if (child.kind() === "spread_element") {
      unreadable.push("...");
    }
  }
  return { values, unreadable };
}

/** The plugin's options object in a bundler config, found by its import binding. */
function bundlerOptions(dir: string): { file: string; values: Record<string, unknown>; unreadable: string[] } | null {
  for (const name of BUNDLER_CONFIGS) {
    const path = joinPath(dir, name);
    if (!files.exists(path)) continue;
    const root = parse({ text: files.read(path), path }).root();
    const locals = new Set<string>();
    for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
      const source = imp.field("source")?.text().slice(1, -1);
      if (!source || !(PLUGIN_MODULES as readonly string[]).includes(source)) continue;
      for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
        const imported = spec.field("name")?.text();
        if (imported && PLUGIN_EXPORTS.has(imported)) locals.add(spec.field("alias")?.text() ?? imported);
      }
      const clause = imp.find({ rule: { kind: "import_clause" } });
      const def = clause?.children().find((c) => c.kind() === "identifier");
      if (def) locals.add(def.text());
    }
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function");
      if (!callee || callee.kind() !== "identifier" || !locals.has(callee.text())) continue;
      const arg = call.field("arguments")?.children().find((c) => c.isNamed());
      if (!arg) return { file: path, values: {}, unreadable: [] };
      if (arg.kind() !== "object") return { file: path, values: {}, unreadable: ["(options)"] };
      return { file: path, ...readObject(arg) };
    }
  }
  return null;
}

function configFor(dir: string, override: ProjectOptions["config"]) {
  let raw: Record<string, unknown> = {};
  let source = "defaults";
  let bundler: Record<string, unknown> | null = null;
  let unreadable: string[] = [];
  const tsr = joinPath(dir, "tsr.config.json");
  if (override) {
    raw = override;
    source = "options";
  } else if (files.exists(tsr)) {
    try {
      raw = JSON.parse(files.read(tsr));
    } catch (e) {
      throw new Error(`${tsr}: not valid JSON (${String(e)})`);
    }
    source = tsr;
  } else {
    const found = bundlerOptions(dir);
    if (found) {
      raw = found.values;
      bundler = found.values;
      unreadable = found.unreadable;
      source = found.file;
    }
  }
  for (const key of ["routesDirectory", "generatedRouteTree", "indexToken", "routeToken", "quoteStyle", "routeFilePrefix"]) {
    if (unreadable.includes(key)) {
      throw new Error(`${source}: the router plugin's '${key}' isn't a literal, so the model can't tell where routes are. Pass tanstackRouter({ config: { ${key}: ... } }).`);
    }
  }
  const pick = <K extends keyof typeof DEFAULTS>(key: K) =>
    (typeof raw[key] === typeof DEFAULTS[key] ? raw[key] : DEFAULTS[key]) as (typeof DEFAULTS)[K] extends string ? string : boolean;
  const config: RouterConfig = {
    routesDirectory: joinPath(dir, pick("routesDirectory") as string),
    generatedRouteTree: joinPath(dir, pick("generatedRouteTree") as string),
    quoteStyle: raw.quoteStyle === "double" ? "double" : "single",
    semicolons: raw.semicolons === true,
    indexToken: pick("indexToken") as string,
    routeToken: pick("routeToken") as string,
    routeFileIgnorePrefix: pick("routeFileIgnorePrefix") as string,
    routeFilePrefix: pick("routeFilePrefix") as string,
    virtualRouteConfig: raw.virtualRouteConfig !== undefined || unreadable.includes("virtualRouteConfig"),
  };
  return { config, source, bundler, unreadable };
}

/** Every package in the target that declares a TanStack Router adapter. */
export function findProjectsIn(options: ProjectOptions): Project[] {
  const out: Project[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const found = detectAdapter(pkg, options.adapters, options.checkVersion !== false);
    if (!found) continue;
    const { config, source, bundler, unreadable } = configFor(pkg.dir, options.config);
    out.push({ dir: pkg.dir, ...found, config, configSource: source, bundlerOptions: bundler, unreadableOptions: unreadable });
  }
  return out.sort((a, b) => b.dir.length - a.dir.length);
}

export function contains(dir: string, path: string): boolean {
  return dir === "." || path === dir || path.startsWith(dir + "/");
}
