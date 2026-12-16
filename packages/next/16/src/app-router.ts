import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

import { findAssetReads, unresolvedAssetWorkspaces, workspacePackageSources, type Flag, type InlinedRead } from "./assets.ts";
import { configOf, configOptionOf, readConfig } from "./config.ts";
import { geistPackaged, scanFonts, type FontScan } from "./fonts.ts";
import type { Segment } from "./paths.ts";
import { MAJOR, appOf, findApps } from "./project.ts";
import { findRoutes } from "./read.ts";
import { readRouteModule, type RouteModule } from "./route-module.ts";
import { findExports } from "./syntax.ts";

/** One Next.js app router app, as the readers below take it. Paths are relative to the target. */
export interface AppRouterApp {
  /** The app's package directory: `.` or `apps/web`. */
  dir: string;
  manifest: string;
  configFile: string | null;
  /** `app` or `src/app` under the app's directory. */
  appDir: string;
  /** True when the app's code lives under `src/`. */
  hasSrc: boolean;
}

/** One file of the app router: where it is and which segments lead to it. */
export interface AppRouterFile {
  kind: string;
  file: string;
  routesDir: string;
  path: string;
  segments: Segment[];
  params: string[];
  slot: string | null;
  router: string;
}

/** `path` (relative to the app) relative to the target. */
export function inApp(app: Pick<AppRouterApp, "dir">, path: string): string {
  return app.dir === "." || app.dir === "" ? path : `${app.dir}/${path}`;
}

/** A target-relative path inside the app, relative to the app. */
export function fromApp(app: Pick<AppRouterApp, "dir">, path: string): string {
  return app.dir === "." || app.dir === "" ? path : path.slice(app.dir.length + 1);
}

function nextAppRouterApps() {
  return findApps({ checkVersion: false }).filter((a) => a.appDir && (Number.isNaN(a.major) || a.major === MAJOR));
}

/**
 * The directories of the target's Next.js 16 app router apps (`.` or `apps/web`), sorted. Counts
 * the same apps as `appRouterApp()`, so a workflow can pick one when there are several.
 */
export function appRouterApps(): string[] {
  return nextAppRouterApps().map((a) => a.dir).sort();
}

/**
 * The Next.js 16 app router app at `wanted`, else the target's only one. An app whose version
 * can't be read counts: inside a pnpm workspace it may declare `next: "catalog:"`, and the
 * catalog is outside a target that is the app's own directory.
 */
export function appRouterApp(wanted?: string): AppRouterApp {
  const apps = nextAppRouterApps();
  const dir = typeof wanted === "string" && wanted ? wanted.replace(/^\.\/|\/$/g, "") : undefined;
  const found = dir ? apps.find((a) => a.dir === dir) : apps.length === 1 ? apps[0] : undefined;
  if (!found) {
    if (!dir && !apps.length) throw new Error(`No Next.js ${MAJOR} app router app in the target: an app's package.json declares next ${MAJOR} and it has an app/ or src/app/ folder. Run it on the repository or the app's directory`);
    const list = apps.map((a) => a.dir).join(", ") || "none";
    throw new Error(dir ? `No Next.js ${MAJOR} app router app at ${wanted} (found: ${list})` : `Pass --param app=<dir> to pick one Next.js ${MAJOR} app router app (found: ${list})`);
  }
  const parent = (dir: string) => dir.slice(0, dir.lastIndexOf("/") + 1);
  if (found.pagesDir && parent(found.pagesDir) !== parent(found.appDir!)) {
    throw new Error(`${found.dir}: Next.js requires app and pages directories at the same level; found ${found.appDir} and ${found.pagesDir}`);
  }
  return { dir: found.dir, manifest: found.manifest, configFile: found.configFile, appDir: found.appDir!, hasSrc: found.appDir === inApp(found, "src/app") };
}

export function appRouterFiles(app: AppRouterApp): AppRouterFile[] {
  return findRoutes(app.manifest, { checkVersion: false })
    .filter((route) => route.app === app.dir && route.router === "app")
    .map(({ node: _node, app: _app, ...route }: { node?: unknown; app: string } & AppRouterFile) => route);
}

/** Layout modules containing an actual JSX `<html>` element, not a comment or string. */
export function documentLayouts(app: AppRouterApp): string[] {
  return appRouterFiles(app)
    .filter((route) => {
      if (route.kind !== "layout" || !/\.[jt]sx?$/.test(route.file)) return false;
      const text = files.read(route.file);
      if (!text.includes("<html")) return false;
      const root = parse({ path: route.file, text, language: "tsx" }).root();
      return root.findAll({ rule: { kind: "jsx_opening_element" } }).some(element => element.field("name")?.text() === "html");
    })
    .map((route) => route.file);
}

function resolveRelative(from: string, specifier: string): string | null {
  const dir = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === ".") continue;
    if (part === "..") {
      if (!dir.length) return null;
      dir.pop();
    }
    else dir.push(part);
  }
  const base = dir.join("/");
  const candidates = /\.[cm]?[jt]sx?$/.test(base) ? [base] :
    [".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"].map(ext => base + ext);
  for (const file of candidates) {
    if (files.exists(file)) return file;
  }
  return null;
}

const RENDERED_KINDS = ["page", "layout", "route", "loading", "error", "not-found"];

/**
 * What each page, layout, boundary and route handler of the app exports, by file. A module that
 * re-exports its component (`export { default } from "../projects/page"`) takes the component's
 * facts from the module that declares it; its metadata and the rest are its own.
 */
export function routeModules(app: AppRouterApp): Record<string, RouteModule> {
  const roots = new Map<string, ReturnType<ReturnType<typeof parse>["root"]>>();
  const rootOf = (file: string) => {
    let root = roots.get(file);
    if (!root) {
      root = parse({ text: files.read(file), path: file }).root();
      roots.set(file, root);
    }
    return root;
  };
  const resolve = (from: string, specifier: string) => {
    if (!specifier.startsWith(".")) return null;
    const file = resolveRelative(from, specifier);
    return file ? { file, root: rootOf(file) } : null;
  };
  const modules: Record<string, RouteModule> = {};
  for (const route of appRouterFiles(app)) {
    if (!RENDERED_KINDS.includes(route.kind)) continue;
    const file = route.file;
    if (!/\.[cm]?[jt]sx?$/.test(file)) {
      const facts = readRouteModule(parse({ text: "", path: `${file}.ts` }).root(), file, resolve);
      facts.unknownExports.push({ file, line: 1, why: "route uses an extension whose compiler output is unknown" });
      modules[file] = facts;
    } else {
      modules[file] = readRouteModule(rootOf(file), file, resolve);
    }
  }
  return modules;
}

/** The parallel route slots next to each layout, by layout file: `modal` for an `@modal` folder. */
export function parallelSlots(app: AppRouterApp): Record<string, string[]> {
  const slots: Record<string, string[]> = {};
  for (const route of appRouterFiles(app)) {
    if (route.kind !== "layout") continue;
    const dir = route.file.split("/").slice(0, -1).join("/");
    slots[route.file] = [...new Set(files.list(`${dir}/@*/**`).map((f) => f.slice(dir.length + 2).split("/")[0]!))];
  }
  return slots;
}

/** A robots, sitemap or manifest file at the app directory's root, and the URL Next.js serves it at. */
export interface MetadataFile {
  name: "robots" | "sitemap" | "manifest";
  file: string;
  path: string;
  contentType: string;
  /** `generateSitemaps`: one sitemap per id. */
  perId: boolean;
  /** Whether the default export may return a promise. */
  async: boolean;
}

const METADATA_FILES = [
  { name: "robots", path: "/robots.txt", contentType: "text/plain" },
  { name: "sitemap", path: "/sitemap.xml", contentType: "application/xml" },
  { name: "manifest", path: "/manifest.webmanifest", contentType: "application/manifest+json" },
] as const;

export function metadataFiles(app: AppRouterApp): MetadataFile[] {
  const { pageExtensions } = appOf(app.manifest, { checkVersion: false });
  return METADATA_FILES.flatMap((route) => {
    const file = pageExtensions
      .filter(ext => /\b[jt]sx?$/.test(ext))
      .map((ext) => `${app.appDir}/${route.name}.${ext}`).find((f) => files.exists(f));
    if (!file) return [];
    const root = parse({ path: file, text: files.read(file) }).root();
    const exports = findExports(root);
    const def = exports.find(entry => entry.name === "default");
    return [
      {
        ...route,
        file,
        perId: exports.some(entry => entry.name === "generateSitemaps") ||
          root.children().some(child => child.kind() === "export_statement" && child.children().some(c => c.kind() === "*")),
        async: metadataMayReturnPromise(def?.functionNode),
      },
    ];
  });
}

function metadataMayReturnPromise(fn?: SgNode | null): boolean {
  if (!fn || /^async\b/.test(fn.text())) return true;
  const body = fn.field("body");
  if (!body) return true;
  const values = body.kind() === "statement_block"
    ? body.findAll({ rule: { kind: "return_statement" } }).map(node => node.children().find(c => c.isNamed() && c.kind() !== "comment"))
    : [body];
  return !values.length || values.some(value => !["array", "object", "string"].includes(String(value?.kind())));
}

/** An opengraph-image, twitter-image, icon or apple-icon module, and the metadata key its image fills. */
export interface ImageFile {
  name: "opengraph-image" | "twitter-image" | "icon" | "apple-icon";
  key: "openGraph" | "twitter" | "icon" | "apple";
  file: string;
  /** The folders from the app directory to the file, as written. */
  dirs: string[];
  /** Under a catch-all, or with `generateImageMetadata`: one image per id or path. */
  perId: boolean;
}

const IMAGE_FILES = [
  { name: "opengraph-image", key: "openGraph" },
  { name: "twitter-image", key: "twitter" },
  { name: "icon", key: "icon" },
  { name: "apple-icon", key: "apple" },
] as const;

export function imageFiles(app: AppRouterApp): ImageFile[] {
  const out: ImageFile[] = [];
  const { pageExtensions } = appOf(app.manifest, { checkVersion: false });
  const extensions = pageExtensions.filter(ext => /\b[jt]sx?$/.test(ext));
  for (const file of files.list(`${app.appDir}/**/*`).sort()) {
    const leaf = file.split("/").at(-1)!;
    const image = IMAGE_FILES.find(f => extensions.some(ext => leaf === `${f.name}.${ext}`));
    if (!image) continue;
    const dirs = file.slice(app.appDir.length + 1).split("/").slice(0, -1);
    if (dirs.some((d) => d.startsWith("_") || d.startsWith("@"))) continue;
    const root = parse({ path: file, text: files.read(file) }).root();
    const perId = dirs.some((d) => d.startsWith("[..") || d.startsWith("[[..")) ||
      findExports(root).some(entry => entry.name === "generateImageMetadata") ||
      root.children().some(child => child.kind() === "export_statement" && child.children().some(c => c.kind() === "*"));
    out.push({ ...image, file, dirs, perId });
  }
  return out;
}

/**
 * The app's own modules: JS and TS under the app, without
 * installed packages, build output, next.config, and anything under the directories in `outside`.
 */
export function sourceFiles(app: AppRouterApp, options: { outside?: readonly string[] } = {}): string[] {
  const descendants = dependencies().packages({ all: true })
    .map(pkg => pkg.dir)
    .filter(dir => dir !== app.dir && (app.dir === "." || dir.startsWith(`${app.dir}/`)));
  const skip = [...descendants, ...(options.outside ?? [])].map((dir) => `${dir.replace(/\/$/, "")}/`);
  return files.list(inApp(app, "**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}")).filter(
    (path) => !skip.some((dir) => path.startsWith(dir)) &&
      !/(^|\/)(node_modules|\.next|\.output|\.git)\//.test(path) &&
      !/^(?:next\.config\.|(?:dist|build|coverage|public)\/)/.test(fromApp(app, path)),
  );
}

/** Whether the app's package.json says `"type": "module"`: Node then loads its `.js` and `.ts` files as ES modules. */
export function usesEsModules(app: AppRouterApp): boolean {
  return JSON.parse(files.read(app.manifest)).type === "module";
}

/** The request boundary file, relative to the app, at the same level as its app directory. */
export function proxyFile(app: AppRouterApp): string | null {
  const proxy = conventionFile(app, "proxy");
  const middleware = conventionFile(app, "middleware");
  if (proxy && middleware) throw new Error(`${app.dir}: both ${proxy} and ${middleware} exist; Next.js only allows one request boundary`);
  return proxy ?? middleware;
}

/** The instrumentation file, relative to the target; null without one. */
export function instrumentationFile(app: AppRouterApp): string | null {
  const file = conventionFile(app, "instrumentation");
  return file === null ? null : inApp(app, file);
}

function conventionFile(app: AppRouterApp, name: string): string | null {
  const { pageExtensions } = appOf(inApp(app, "package.json"), { checkVersion: false });
  const found = pageExtensions.map((ext) => `${app.hasSrc ? "src/" : ""}${name}.${ext}`).filter((f) => files.exists(inApp(app, f)));
  if (found.length > 1) throw new Error(`${app.dir}: multiple ${name} files (${found.join(", ")}); can't select one`);
  return found[0] ?? null;
}

/** Where next.config keeps its config object, and the plugins wrapped around it. */
export interface NextConfigObject {
  file: string;
  /** The object literal's first and last byte in the file. */
  start: number;
  end: number;
  wrappers: string[];
  /** Spread/computed keys can add or override options that are not visible in the object literal. */
  unknownOptions: { line: number; why: string }[];
}

/** next.config's exported object; null without a config file. */
export function nextConfig(app: AppRouterApp): NextConfigObject | null {
  if (!app.configFile) return null;
  const config = configOf(app.configFile, { checkVersion: false });
  if (!config) throw new Error(`${app.configFile}: the Next.js model found no config in it`);
  const { start, end } = config.node.range();
  const unknownOptions = ["spread_element", "computed_property_name"].flatMap(kind =>
    config.node.findAll({ rule: { kind } }).map(node => ({ line: node.range().start.line + 1, why: kind === "spread_element" ? "spread options are not evaluated" : "computed option keys are not evaluated" })),
  ).sort((a, b) => a.line - b.line);
  return { file: config.file, start: start.index, end: end.index, wrappers: config.wrappers, unknownOptions };
}

/**
 * The app's dependencies that import next/* themselves (they list next as a peer): those in
 * `nextPeers` when a lockfile step read them, else read from installed packages, the app's
 * node_modules then the root's.
 */
export function packagesImportingNext(app: AppRouterApp, nextPeers?: readonly string[]): string[] {
  const pkg = JSON.parse(files.read(app.manifest));
  const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
  const names = Object.keys(deps).filter((name) => name !== "next" && !/^(workspace|link|file):/.test(deps[name]!));
  if (nextPeers) return names.filter((name) => nextPeers.includes(name));
  return names.filter((name) => {
    try {
      const manifest = [inApp(app, `node_modules/${name}/package.json`), `node_modules/${name}/package.json`].find((f) => files.exists(f));
      return Boolean(manifest && JSON.parse(files.read(manifest)).peerDependencies?.next);
    } catch {
      return false;
    }
  });
}

/** The @tailwindcss/postcss range the app or a package of its workspace declares, when the app has a PostCSS config; else null. */
export function postcssTailwind(app: AppRouterApp): string | null {
  const name = "@tailwindcss/postcss";
  const packageConfig = JSON.parse(files.read(app.manifest)).postcss as { plugins?: unknown } | undefined;
  const dirs = [app.dir];
  while (dirs.at(-1) !== ".") dirs.push(dirs.at(-1)!.split("/").slice(0, -1).join("/") || ".");
  const names = [".postcssrc.json", "postcss.config.json", ".postcssrc.js", "postcss.config.js", "postcss.config.mjs", "postcss.config.cjs"];
  let plugins = packageConfig?.plugins;
  if (!packageConfig || typeof packageConfig !== "object") {
    const config = dirs.flatMap(dir => names.map(file => inApp({ dir }, file))).find(file => files.exists(file));
    if (!config) return null;
    const text = files.read(config);
    if (config.endsWith(".json")) {
      // Next permits JSON5. An unsupported expression must not become a plugin guess.
      try { plugins = JSON.parse(text).plugins; } catch { return null; }
    } else {
      const root = parse({ path: config, text }).root();
      const cfg = readConfig(root, config);
      if (cfg) plugins = configOptionOf(cfg, "plugins")?.value;
    }
  }
  const enabled = Array.isArray(plugins)
    ? plugins.some(plugin => plugin === name || (Array.isArray(plugin) && plugin[0] === name && enabledPostcssOptions(plugin[1])))
    : plugins !== null && typeof plugins === "object" && Object.hasOwn(plugins, name) && enabledPostcssOptions((plugins as Record<string, unknown>)[name]);
  if (!enabled) return null;
  const packages = dependencies().packages({ all: true });
  const declaration = dirs.map(dir => packages.find(p => p.dir === dir)?.declaration(name)).find(Boolean);
  return declaration?.resolved ?? null;
}

function enabledPostcssOptions(value: unknown): boolean {
  return value === true || typeof value === "string" || (value !== null && typeof value === "object");
}

/**
 * The fonts the app loads through next/font and geist/font, in its own modules (`sources`) and in
 * the workspace packages it uses, whose shared brand font reaches the app's pages too.
 */
export function fonts(app: AppRouterApp, sources: readonly string[]): FontScan {
  const geist = dependencies().packages({ all: true }).find((p) => p.dir === app.dir)?.declaration("geist");
  const scan = scanFonts([...sources, ...workspacePackageSources(app.dir)], { geistFiles: geistPackaged(geist && { minVersion: geist.minVersion(), acceptsNextMajor: geist.accepts("2.0.0") }) });
  scan.flagged.push(...unresolvedAssetWorkspaces(app.dir));
  return scan;
}

/** Reads of fonts and images that Next.js's build traces and ships with the server, in the app and the workspace packages it uses. */
export function tracedAssetReads(app: AppRouterApp): { inlined: InlinedRead[]; flagged: Flag[] } {
  return findAssetReads(app.dir);
}
