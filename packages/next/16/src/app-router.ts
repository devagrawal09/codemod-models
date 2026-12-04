import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

import { findAssetReads, workspacePackageSources, type Flag, type InlinedRead } from "./assets.ts";
import { configOf, type NextConfig } from "./config.ts";
import { geistPackaged, scanFonts, type FontScan } from "./fonts.ts";
import type { Segment } from "./paths.ts";
import { MAJOR, findApps } from "./project.ts";
import { findRoutes } from "./read.ts";
import { readRouteModule, type RouteModule } from "./route-module.ts";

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

/**
 * The Next.js 16 app router app at `wanted`, else the target's only one. An app whose version
 * can't be read counts: inside a pnpm workspace it may declare `next: "catalog:"`, and the
 * catalog is outside a target that is the app's own directory.
 */
export function appRouterApp(wanted?: string): AppRouterApp {
  const apps = findApps({ checkVersion: false }).filter((a) => a.appDir && (Number.isNaN(a.major) || a.major === MAJOR));
  const dir = typeof wanted === "string" && wanted ? wanted.replace(/^\.\/|\/$/g, "") : undefined;
  const found = dir ? apps.find((a) => a.dir === dir) : apps.length === 1 ? apps[0] : undefined;
  if (!found) {
    const list = apps.map((a) => a.dir).join(", ") || "none";
    throw new Error(dir ? `No Next.js ${MAJOR} app router app at ${wanted} (found: ${list})` : `Pass --param app=<dir> to pick one Next.js ${MAJOR} app router app (found: ${list})`);
  }
  return { dir: found.dir, manifest: found.manifest, configFile: found.configFile, appDir: found.appDir!, hasSrc: found.appDir === inApp(found, "src/app") };
}

export function appRouterFiles(app: AppRouterApp): AppRouterFile[] {
  return findRoutes(undefined, { checkVersion: false })
    .filter((route) => route.app === app.dir && route.router === "app")
    .map(({ node: _node, app: _app, ...route }: { node?: unknown; app: string } & AppRouterFile) => route);
}

/** The layouts that render `<html>`: the root layout, or several when route groups each have their own. */
export function documentLayouts(app: AppRouterApp): string[] {
  return appRouterFiles(app)
    .filter((route) => route.kind === "layout" && /<html[\s>]/.test(files.read(route.file)))
    .map((route) => route.file);
}

function resolveRelative(from: string, specifier: string): string | null {
  const dir = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === ".") continue;
    if (part === "..") dir.pop();
    else dir.push(part);
  }
  const base = dir.join("/");
  for (const ext of [".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts"]) {
    if (files.exists(base + ext)) return base + ext;
  }
  return null;
}

/**
 * Reads route modules by path, each once. A module that re-exports its component
 * (`export { default } from "../projects/page"`) takes the component's facts from the module that
 * declares it; its metadata and the rest are its own.
 */
export function routeModules(): (file: string) => RouteModule {
  const cache = new Map<string, RouteModule>();
  const read = (file: string): RouteModule => {
    let found = cache.get(file);
    if (!found) {
      found = readRouteModule(parse({ text: files.read(file), path: file }).root(), file);
      if (found.component.kind === "reexport" && found.component.reexportFrom?.startsWith(".")) {
        const target = resolveRelative(file, found.component.reexportFrom);
        if (target) found = { ...found, client: read(target).client, guards: read(target).guards, component: { ...read(target).component, kind: "reexport", reexportFrom: found.component.reexportFrom } };
      }
      cache.set(file, found);
    }
    return found;
  };
  return read;
}

/** The parallel route slots next to a layout: `modal` for an `@modal` folder. */
export function parallelSlots(layoutFile: string): string[] {
  const dir = layoutFile.split("/").slice(0, -1).join("/");
  return [...new Set(files.list(`${dir}/@*/**`).map((f) => f.slice(dir.length + 2).split("/")[0]!))];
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
  return METADATA_FILES.flatMap((route) => {
    const file = ["ts", "js"].map((ext) => `${app.appDir}/${route.name}.${ext}`).find((f) => files.exists(f));
    if (!file) return [];
    const text = files.read(file);
    return [
      {
        ...route,
        file,
        perId: /export\s+(async\s+)?function\s+generateSitemaps\b/.test(text),
        async: !/export\s+default\s+function\b/.test(text) || /\bPromise\s*</.test(text),
      },
    ];
  });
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
  for (const file of files.list(`${app.appDir}/**/{${IMAGE_FILES.map((f) => f.name).join(",")}}.{tsx,ts,jsx,js}`).sort()) {
    const dirs = file.slice(app.appDir.length + 1).split("/").slice(0, -1);
    const name = file.split("/").at(-1)!.replace(/\.[jt]sx?$/, "") as ImageFile["name"];
    if (dirs.some((d) => d.startsWith("_") || d.startsWith("@"))) continue;
    const perId = dirs.some((d) => d.startsWith("[..") || d.startsWith("[[..")) || /export\s+(async\s+)?function\s+generateImageMetadata\b/.test(files.read(file));
    out.push({ name, key: IMAGE_FILES.find((f) => f.name === name)!.key, file, dirs, perId });
  }
  return out;
}

/**
 * The app's own modules: JS and TS under the app (or under `src/` and at the app's root), without
 * installed packages, build output, next.config, and anything under the directories in `outside`.
 */
export function sourceFiles(app: AppRouterApp, options: { outside?: readonly string[] } = {}): string[] {
  const exts = ["ts", "tsx", "js", "jsx", "mjs"];
  const include = app.hasSrc ? exts.flatMap((e) => [`src/**/*.${e}`, `*.${e}`]) : exts.map((e) => `**/*.${e}`);
  const skip = (options.outside ?? []).map((dir) => `${dir.replace(/\/$/, "")}/`);
  return [...new Set(include.flatMap((p) => files.list(inApp(app, p))))].filter(
    (path) => !skip.some((dir) => path.startsWith(dir)) && !/(^|\/)(node_modules|\.next|\.output)\//.test(path) && !/^next\.config\./.test(fromApp(app, path)),
  );
}

/** The module-level directive (`"use client"`, `"use server"`), or null. */
export function directiveOf(root: SgNode): { node: SgNode; value: string } | null {
  for (const child of root.children()) {
    if (child.kind() === "comment") continue;
    if (child.kind() !== "expression_statement") return null;
    const string = child.children().find((c) => c.kind() === "string");
    if (!string || child.children().filter((c) => c.kind() !== ";").length !== 1) return null;
    return { node: child, value: string.text().slice(1, -1) };
  }
  return null;
}

/** One function a `"use server"` module exports. */
export interface ServerActionExport {
  name: string;
  /** The export statement. */
  node: SgNode;
  /** The function, or whatever expression the export is bound to. */
  valueText: string;
  /** How many arguments it takes; Infinity when the value isn't a function the model can read. */
  arity: number;
}

function parameterCount(params: SgNode): number {
  if (params.kind() === "identifier") return 1;
  return params.children().filter((c) => /parameter|identifier|pattern/.test(String(c.kind())) && c.kind() !== "comment").length;
}

/**
 * The exports of a `"use server"` module. Next.js only lets such a module export async functions,
 * so a value the model can't read (`authActionClient.action(...)`) is one too.
 */
export function serverActionExports(root: SgNode): ServerActionExport[] {
  const actions: ServerActionExport[] = [];
  for (const statement of root.children().filter((c) => c.kind() === "export_statement")) {
    const declaration = statement.field("declaration");
    if (!declaration) continue;
    if (declaration.kind() === "function_declaration") {
      actions.push({ name: declaration.field("name")!.text(), node: statement, valueText: declaration.text(), arity: parameterCount(declaration.field("parameters")!) });
    } else if (declaration.kind() === "lexical_declaration") {
      for (const declarator of declaration.children().filter((c) => c.kind() === "variable_declarator")) {
        const value = declarator.field("value");
        const name = declarator.field("name")!;
        if (!value || name.kind() !== "identifier") continue;
        const isFunction = /^(arrow_function|function_expression|function)$/.test(String(value.kind()));
        const params = isFunction ? (value.field("parameters") ?? value.field("parameter")) : null;
        actions.push({ name: name.text(), node: statement, valueText: value.text(), arity: isFunction ? (params ? parameterCount(params) : 0) : Number.POSITIVE_INFINITY });
      }
    }
  }
  return actions;
}

/** The request boundary file, relative to the app: proxy.ts, else the deprecated middleware.ts. */
export function proxyFile(app: AppRouterApp): string | null {
  return ["src/proxy.ts", "proxy.ts", "src/middleware.ts", "middleware.ts"].find((f) => files.exists(inApp(app, f))) ?? null;
}

export function isInstrumentationFile(app: AppRouterApp, path: string): boolean {
  return /^(src\/)?instrumentation\.(ts|js)$/.test(fromApp(app, path));
}

/** next.config's exported object, with the plugins wrapped around it; null without a config file. */
export function nextConfig(app: AppRouterApp): NextConfig | null {
  if (!app.configFile) return null;
  const config = configOf(app.configFile, { checkVersion: false });
  if (!config) throw new Error(`${app.configFile}: the Next.js model found no config in it`);
  return config;
}

/**
 * The app's dependencies that import next/* themselves (they list next as a peer): those in
 * `nextPeers` when a lockfile step read them, else read from installed packages, the app's
 * node_modules then the root's.
 */
export function packagesImportingNext(app: AppRouterApp, nextPeers?: readonly string[]): string[] {
  const pkg = JSON.parse(files.read(app.manifest));
  const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies };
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
  if (!["postcss.config.mjs", "postcss.config.js", "postcss.config.cjs", "postcss.config.ts", ".postcssrc.json"].some((f) => files.exists(inApp(app, f)))) return null;
  const packages = dependencies().packages({ all: true });
  const own = packages.find((p) => p.dir === app.dir)?.declaration("@tailwindcss/postcss");
  const declaration = own ?? packages.map((p) => p.declaration("@tailwindcss/postcss")).find(Boolean);
  return declaration?.range ?? null;
}

/**
 * The fonts the app loads through next/font and geist/font, in its own modules (`sources`) and in
 * the workspace packages it uses, whose shared brand font reaches the app's pages too.
 */
export function fonts(app: AppRouterApp, sources: readonly string[]): FontScan {
  const geist = dependencies().packages({ all: true }).find((p) => p.dir === app.dir)?.declaration("geist");
  return scanFonts([...sources, ...workspacePackageSources(app.dir)], { geistFiles: geistPackaged(geist && { minVersion: geist.minVersion(), acceptsNextMajor: geist.accepts("2.0.0") }) });
}

/** Reads of fonts and images that Next.js's build traces and ships with the server, in the app and the workspace packages it uses. */
export function tracedAssetReads(app: AppRouterApp): { inlined: InlinedRead[]; flagged: Flag[] } {
  return findAssetReads(app.dir);
}
