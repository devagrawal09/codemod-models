// The migration's steps, run on one Next.js 16 app router app, as plain
// helpers: call them inside a workflow's step(() => ...). Each step is exported
// so a repo's own workflow can run extra steps before, between or after them;
// migrateFromNextToStart runs all of them in order, in one step.
import { parse } from "codemod/ast-grep";
import { createFile, deleteFile, replace } from "codemod/ast-edit";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { commitChanges } from "codemod/workflow";
import { next } from "@codemod-models/next-16";

import { emitRoute, relativeImport } from "./emit.ts";
import { findAssetReads, workspacePackageSources, type Flag } from "./assets.ts";
import { readFacts, type SourceFacts } from "./facts.ts";
import { planRoutes, type NextRouteFile, type Plan, type PlannedRoute } from "./plan.ts";
import { migrateRoot } from "./root.ts";
import { GEIST_FONTS_PREFIX, fontsCss, geistFontsAlias, geistPackaged, googleFontsHref, googleFontsModule, scanFonts } from "./fonts.ts";
import { MODULE_MAP, hasServerActions, migrateInstrumentation, migrateReactCache, migrateUseServer, migrateWorkerUrls, rewriteModules } from "./code.ts";
import { VERSIONS, type ConfigFacts, migrateNextConfig, migratePackageJson, migrateTsconfig, migrateVitestConfig, nextAliasLines, routerText, serverEntryText, viteConfigText } from "./config.ts";
import { supportFiles } from "./support/files.ts";
import { ROUTER_CONTEXT_IMPORT, TEST_ROUTER_FILE, migrateRouterTest, testRouterText } from "./router-tests.ts";

/** The app being migrated. Paths are relative to the workflow's target. */
export interface StartApp {
  /** The app's package directory: `.` or `apps/web`. */
  dir: string;
  manifest: string;
  configFile: string | null;
  /** True when the Next.js code lives under `src/`. */
  hasSrc: boolean;
}

export interface MigrateOptions {
  /** The app's directory under the target. Defaults to `--param app=...`, else the only Next.js 16 app in the target. */
  app?: string;
}

/** Start's source directory, under the app. TanStack Start reads routes from src/routes. */
const START_SRC = "src";
/** Where the Next.js stand-in modules go, relative to the app. */
export const SUPPORT_DIR = `${START_SRC}/start`;
const ROUTES_DIR = `${START_SRC}/routes`;
// An app read from inside a pnpm workspace (`-t apps/web`) declares `next: "catalog:"`,
// whose version is outside the target, so apps on an unreadable version count too.
const nextModel = () => next({ checkVersion: false });

const REMOVED_PACKAGES = ["next", "eslint-config-next", "@next/eslint-plugin-next", "@lingui/swc-plugin", "@lingui/loader"];


/** `path` (relative to the app) relative to the target. */
export function inApp(app: StartApp, path: string): string {
  return app.dir === "." || app.dir === "" ? path : `${app.dir}/${path}`;
}

/** A target-relative path inside the app, relative to the app. */
function fromApp(app: StartApp, path: string): string {
  return app.dir === "." || app.dir === "" ? path : path.slice(app.dir.length + 1);
}

/** The Next.js 16 app to migrate: `options.app` (a workflow's `--param app=...`), else the target's only app. */
export function findStartApp(options: MigrateOptions = {}): StartApp {
  const apps = nextModel().findApps().filter((a) => a.appDir && (Number.isNaN(a.major) || a.major === 16));
  const wanted = typeof options.app === "string" && options.app ? options.app : undefined;
  const found = wanted ? apps.find((a) => a.dir === wanted.replace(/^\.\/|\/$/g, "")) : apps.length === 1 ? apps[0] : undefined;
  if (!found) {
    const list = apps.map((a) => a.dir).join(", ") || "none";
    throw new Error(
      wanted
        ? `No Next.js 16 app router app at ${wanted} (found: ${list})`
        : `Pass --param app=<dir> to pick one Next.js 16 app router app (found: ${list})`,
    );
  }
  return { dir: found.dir, manifest: found.manifest, configFile: found.configFile, hasSrc: found.appDir === inApp({ dir: found.dir } as StartApp, "src/app") };
}

/** Maps each app router file to the TanStack Start route file it becomes. */
export function planStartRoutes(app: StartApp): Plan {
  const routes = nextModel()
    .findRoutes()
    .filter((route) => route.app === app.dir && route.router === "app")
    .map(({ node: _node, app: _app, ...route }: { node?: unknown; app: string } & NextRouteFile & { router: string }) => route);
  const plan = planRoutes(routes as NextRouteFile[], inApp(app, ROUTES_DIR));
  if (plan.routes.some((route) => route.kind === "root")) return plan;
  // Root layouts under a segment (`app/[locale]/layout.tsx`): the shallowest one that renders <html> gives the document.
  const nested = plan.routes
    .filter((route) => route.kind === "layout" && /<html[\s>]/.test(files.read(route.source)))
    .sort((a, b) => a.source.split("/").length - b.source.split("/").length)[0];
  if (!nested) return plan;
  const root = { ...nested, kind: "root" as const, routeFile: inApp(app, `${ROUTES_DIR}/__root.tsx`), id: "__root__", pending: null, error: null, notFound: null, nestedRoot: true };
  return { ...plan, routes: [...plan.routes, root].sort((a, b) => a.routeFile.localeCompare(b.routeFile)) };
}

/** Next.js's metadata route files at the app directory's root: the URL each serves and how its result is sent. */
const METADATA_ROUTES = [
  { name: "robots", path: "/robots.txt", file: "robots[.]txt.ts", body: (value: string) => `robotsToText(${value})`, type: "text/plain" },
  { name: "sitemap", path: "/sitemap.xml", file: "sitemap[.]xml.ts", body: (value: string) => `sitemapToXml(${value})`, type: "application/xml" },
  { name: "manifest", path: "/manifest.webmanifest", file: "manifest[.]webmanifest.ts", body: (value: string) => `JSON.stringify(${value})`, type: "application/manifest+json" },
] as const;

/**
 * robots.ts, sitemap.ts and manifest.ts become server routes that serialize
 * what their default export returns. One that takes arguments (generateSitemaps)
 * or whose URL another route already serves is skipped.
 */
export function metadataRouteFiles(app: StartApp, plan: Plan): { changes: ReturnType<typeof createFile>[]; skipped: { file: string; why: string }[] } {
  const appDir = inApp(app, app.hasSrc ? "src/app" : "app");
  const taken = new Set(plan.routes.map((route) => route.id.replace(/\/\([^/]*\)/g, "").replace(/\/$/, "")));
  const changes: ReturnType<typeof createFile>[] = [];
  const skipped: { file: string; why: string }[] = [];
  for (const route of METADATA_ROUTES) {
    const source = ["ts", "js"].map((ext) => `${appDir}/${route.name}.${ext}`).find((f) => files.exists(f));
    if (!source) continue;
    if (taken.has(route.path)) {
      skipped.push({ file: source, why: `${route.path} is already a route` });
      continue;
    }
    const text = files.read(source);
    if (/export\s+(async\s+)?function\s+generateSitemaps\b/.test(text)) {
      skipped.push({ file: source, why: "generateSitemaps: one sitemap per id" });
      continue;
    }
    const routeFile = inApp(app, `${ROUTES_DIR}/${route.file}`);
    // Awaiting a function that isn't async fails lint; one that only returns a promise is still awaited.
    const awaited = !/export\s+default\s+function\b/.test(text) || /\bPromise\s*</.test(text);
    const serialize = route.name === "manifest" ? [] : [`import { ${route.name === "robots" ? "robotsToText" : "sitemapToXml"} } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${SUPPORT_DIR}/metadata.ts`)))};`];
    changes.push(
      createFile(
        routeFile,
        `// Next.js served ${source.slice(appDir.length + 1)} as ${route.path}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "@tanstack/react-router";
import ${route.name} from ${JSON.stringify(relativeImport(routeFile, source))};
${serialize.join("\n")}${serialize.length ? "\n" : ""}
export const Route = createFileRoute(${JSON.stringify(route.path)})({
  server: {
    handlers: {
      GET: ${awaited ? "async " : ""}() => new Response(${route.body(`${awaited ? "await " : ""}${route.name}()`)}, { headers: { "Content-Type": ${JSON.stringify(route.type)} } }),
    },
  },
});
`,
      ),
    );
  }
  return { changes, skipped };
}

/** Next.js's image metadata files, the metadata key each fills and the URL segment each serves. */
const IMAGE_FILES = [
  { name: "opengraph-image", key: "openGraph" },
  { name: "twitter-image", key: "twitter" },
  { name: "icon", key: "icon" },
  { name: "apple-icon", key: "apple" },
] as const;

/**
 * opengraph-image.tsx, twitter-image.tsx, icon.tsx and apple-icon.tsx become server routes that
 * call the default export (an ImageResponse) at the URL Next.js served it from, and `heads` gives
 * the route at the same folder the metadataToHead() argument that adds their head tags, keyed by
 * route file. Ones under a catch-all, or that take generateImageMetadata ids, are skipped.
 */
export function imageRouteFiles(app: StartApp, plan: Plan): { changes: ReturnType<typeof createFile>[]; skipped: { file: string; why: string }[]; heads: Map<string, string> } {
  const appDir = inApp(app, app.hasSrc ? "src/app" : "app");
  const changes: ReturnType<typeof createFile>[] = [];
  const skipped: { file: string; why: string }[] = [];
  const byDir = new Map<string, Record<string, string>>();
  for (const source of files.list(`${appDir}/**/{${IMAGE_FILES.map((f) => f.name).join(",")}}.{tsx,ts,jsx,js}`).sort()) {
    const dirs = source.slice(appDir.length + 1).split("/").slice(0, -1);
    const name = source.split("/").at(-1)!.replace(/\.[jt]sx?$/, "");
    if (dirs.some((d) => d.startsWith("_") || d.startsWith("@"))) continue;
    if (dirs.some((d) => d.startsWith("[..") || d.startsWith("[[..")) || /export\s+(async\s+)?function\s+generateImageMetadata\b/.test(files.read(source))) {
      skipped.push({ file: source, why: `${name}: Next.js served one image per id or path; write its route by hand` });
      continue;
    }
    const segments = dirs.filter((d) => !/^\(.*\)$/.test(d)).map((d) => d.replace(/^\[(.+)\]$/, "$$$1"));
    const id = `/${[...segments, name].join("/")}`;
    const routeFile = inApp(app, `${ROUTES_DIR}/${[...segments, `${name}.ts`].join("/")}`);
    const params = segments.filter((s) => s.startsWith("$"));
    changes.push(
      createFile(
        routeFile,
        `// Next.js served ${source.slice(appDir.length + 1)} as ${id}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "@tanstack/react-router";
import Image from ${JSON.stringify(relativeImport(routeFile, source))};
import { syncable } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${SUPPORT_DIR}/next/syncable.ts`)))};

// Image functions written for Next.js 14 take params as a plain object, later ones as a promise.
const render = Image as unknown as (props: { params: unknown }) => Response | Promise<Response>;

export const Route = createFileRoute(${JSON.stringify(id)})({
  server: {
    handlers: {
      GET: async (${params.length ? "{ params }" : ""}) => render({ params: syncable(${params.length ? "params" : "{}"}) }),
    },
  },
});
`,
      ),
    );
    const url = `/${[...segments.map((s) => (s.startsWith("$") ? `\${data.params.${s.slice(1)}}` : s)), name].join("/")}`;
    const key = IMAGE_FILES.find((f) => f.name === name)!.key;
    byDir.set(dirs.join("/"), { ...byDir.get(dirs.join("/")), [key]: params.length ? `\`${url}\`` : JSON.stringify(url) });
  }
  const heads = new Map<string, string>();
  for (const [dir, images] of byDir) {
    const at = plan.routes.filter((r) => r.kind !== "handler" && r.source.slice(appDir.length + 1).split("/").slice(0, -1).join("/") === dir);
    const route = at.find((r) => r.kind === "layout") ?? at.find((r) => r.kind === "root") ?? at.find((r) => r.kind === "page");
    if (route) heads.set(route.routeFile, `{ ${Object.entries(images).map(([k, v]) => `${k}: ${v}`).join(", ")} }`);
  }
  return { changes, skipped, heads };
}

/** Writes src/routes/** and the Next.js stand-in modules under src/start/. */
export function writeStartRoutes(app: StartApp, plan: Plan) {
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
  const factsCache = new Map<string, SourceFacts>();
  const facts = (file: string): SourceFacts => {
    let found = factsCache.get(file);
    if (!found) {
      found = readFacts(parse({ text: files.read(file), path: file }).root(), file);
      if (found.component.kind === "reexport" && found.component.reexportFrom?.startsWith(".")) {
        // `export { default } from "../projects/page"`: the props are the target's.
        const target = resolveRelative(file, found.component.reexportFrom);
        // Only the component is re-exported; metadata and the rest are this file's own.
        if (target) found = { ...found, client: facts(target).client, guards: facts(target).guards, component: { ...facts(target).component, kind: "reexport", reexportFrom: found.component.reexportFrom } };
      }
      factsCache.set(file, found);
    }
    return found;
  };
  const support = (from: string, module: string) => relativeImport(from, inApp(app, `${SUPPORT_DIR}/${module}.ts`));
  const slots = (layoutFile: string) => {
    const dir = layoutFile.split("/").slice(0, -1).join("/");
    return [...new Set(files.list(`${dir}/@*/**`).map((f) => f.slice(dir.length + 2).split("/")[0]))];
  };
  const images = imageRouteFiles(app, plan);
  const changes = [];
  const geist = dependencies().packages({ all: true }).find((p) => p.dir === app.dir)?.declaration("geist");
  // Fonts a workspace package the app uses declares (a shared brand font) reach the app's pages too.
  const fonts = scanFonts([...appSourcePaths(app), ...workspacePackageSources(app.dir)], { geistFiles: geistPackaged(geist && { minVersion: geist.minVersion(), acceptsNextMajor: geist.accepts("2.0.0") }) });
  const fontsCssFile = inApp(app, `${SUPPORT_DIR}/next/fonts.css`);
  const written = { ...supportFiles, "next/font-google.ts": googleFontsModule(fonts.googleExports) };
  for (const route of plan.routes) {
    if (route.kind === "root") {
      const layout = parse({ text: files.read(route.source), path: route.source }).root();
      const rootFonts = fonts.calls.length ? { css: relativePath(route.routeFile, fontsCssFile), google: googleFontsHref(fonts.calls) } : undefined;
      const root = migrateRoot(layout, route, facts(route.source), support, rootFonts, images.heads.get(route.routeFile));
      changes.push(...root.edits, createFile(route.routeFile, root.routeText));
      continue;
    }
    changes.push(createFile(route.routeFile, emitRoute(route, { facts, support, slots, fileImages: images.heads.get(route.routeFile) })));
  }
  const metadata = metadataRouteFiles(app, plan);
  changes.push(...metadata.changes, ...images.changes);
  for (const [path, text] of Object.entries(written)) changes.push(createFile(inApp(app, `${SUPPORT_DIR}/${path}`), text));
  if (fonts.calls.length) changes.push(createFile(fontsCssFile, fontsCss(fonts.calls, fontsCssFile)));
  commitChanges(changes);
  return { routes: plan.routes.length + metadata.changes.length + images.changes.length, skipped: [...plan.skipped, ...metadata.skipped, ...images.skipped], flagged: [...slotFlags(plan), ...fonts.flagged] };
}

/**
 * One flag per parallel route slot folder (`@modal`) the plan left out: Start
 * has no slots, so what the slot rendered needs a page or layout of its own.
 */
export function slotFlags(plan: Plan): Flag[] {
  const folders = new Map<string, string[]>();
  for (const { file } of plan.skipped) {
    const folder = file.match(/^(.*?\/@[^/]+)\//)?.[1];
    if (folder) folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders].map(([folder, inside]) => ({
    file: inside.find((f) => /\/page\.[jt]sx?$/.test(f)) ?? inside[0]!,
    why: `parallel route slot ${folder.split("/").at(-1)} isn't migrated (${inside.length} file${inside.length === 1 ? "" : "s"}); Start has no slots, so render it from a page or layout`,
  }));
}

/** The app's own modules: JS and TS under the app (or src/ and the app's root files), outside the code the migration writes. */
export function appSourcePaths(app: StartApp): string[] {
  const exts = ["ts", "tsx", "js", "jsx", "mjs"];
  const include = app.hasSrc ? exts.flatMap((e) => [`src/**/*.${e}`, `*.${e}`]) : exts.map((e) => `**/*.${e}`);
  const skip = [`${inApp(app, SUPPORT_DIR)}/`, `${inApp(app, ROUTES_DIR)}/`];
  return [...new Set(include.flatMap((p) => files.list(inApp(app, p))))].filter(
    (path) =>
      !skip.some((dir) => path.startsWith(dir)) &&
      !/(^|\/)(node_modules|\.next|\.output)\//.test(path) &&
      !/^next\.config\./.test(fromApp(app, path)),
  );
}

/** JSON with comments and trailing commas, as tsconfig.json allows. */
export function parseJsonc(text: string): any {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      const end = /"(?:[^"\\]|\\.)*"/y;
      end.lastIndex = i;
      const string = end.exec(text)?.[0] ?? c;
      out += string;
      i += string.length - 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i < 0) break;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/** `to` (relative to the target, extension kept) as seen from the file `from`. */
function relativePath(from: string, to: string): string {
  const fromDir = from.split("/").slice(0, -1);
  const parts = to.split("/");
  let i = 0;
  while (i < fromDir.length && i < parts.length - 1 && fromDir[i] === parts[i]) i++;
  return `${"../".repeat(fromDir.length - i) || "./"}${parts.slice(i).join("/")}`;
}

/**
 * Rewrites the app's own modules: next/* imports, "use server" modules,
 * React cache(), worker URLs, instrumentation.ts. Returns the instrumentation
 * file it rewrote and the modules whose server actions became server functions, relative to the app.
 */
export function rewriteAppCode(app: StartApp, plan: { readonly routes: readonly Pick<PlannedRoute, "source" | "pending" | "error" | "notFound">[] }): AppCode {
  const routeModules = new Set(plan.routes.flatMap((route) => [route.source, route.pending, route.error, route.notFound].filter((f): f is string => Boolean(f))));
  const supportDir = inApp(app, SUPPORT_DIR);
  const paths = appSourcePaths(app);
  let instrumentation: string | undefined;
  const actionModules: string[] = [];
  for (const path of paths) {
    const root = parse({ text: files.read(path), path, language: "tsx" }).root();
    const isInstrumentation = /^(src\/)?instrumentation\.(ts|js)$/.test(fromApp(app, path));
    if (hasServerActions(root, routeModules.has(path))) actionModules.push(fromApp(app, path));
    const edits = [
      ...rewriteModules(root, path, supportDir),
      ...migrateUseServer(root, path, supportDir, routeModules.has(path)),
      ...migrateReactCache(root, path, supportDir),
      ...migrateWorkerUrls(root),
      ...(isInstrumentation ? migrateInstrumentation(root) : []),
    ];
    if (!edits.length) continue;
    commitChanges(edits);
    if (isInstrumentation) instrumentation = fromApp(app, path);
  }
  return { instrumentation: instrumentation ?? null, actionModules };
}

/**
 * Component tests that mount Next.js's private router contexts render under a TanStack Router
 * instead (router-tests.ts); ones the migration can't follow are flagged and left as they are.
 */
export function rewriteRouterTests(app: StartApp): { routerTests: string[]; flagged: Flag[] } {
  const helper = inApp(app, `${SUPPORT_DIR}/${TEST_ROUTER_FILE}`);
  const changes = [];
  const routerTests: string[] = [];
  const flagged: Flag[] = [];
  for (const path of appSourcePaths(app)) {
    const text = files.read(path);
    if (!ROUTER_CONTEXT_IMPORT.test(text)) continue;
    const migrated = migrateRouterTest(path, text, relativeImport(path, helper));
    if (!migrated) continue;
    flagged.push(...migrated.flagged);
    if (migrated.text === undefined) continue;
    changes.push(replace(parse({ text, path, language: "tsx" }).root(), migrated.text));
    routerTests.push(path);
  }
  if (routerTests.length) changes.push(createFile(helper, testRouterText));
  if (changes.length) commitChanges(changes);
  return { routerTests, flagged };
}

export interface AppCode {
  readonly instrumentation: string | null;
  readonly actionModules: readonly string[];
}

/** Tools whose minor versions are interchangeable, so the repo's copy on the same major is enough. */
const SAME_MAJOR = new Set(["@babel/core", "babel-plugin-react-compiler", "@tanstack/react-query"]);

const versionParts = (v: string) => v.split(/[.-]/).slice(0, 3).map(Number);
function atLeast(version: string, floor: string): boolean {
  const [a, b] = [versionParts(version), versionParts(floor)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return true;
}

/** A pnpm catalog entry to raise to the version the migration needs. */
export interface CatalogRaise {
  file: string;
  catalog: string;
  name: string;
  range: string;
}

/**
 * What other packages in the target declare for the dependencies the
 * migration adds, so the app shares their copy: a second copy of Vite breaks
 * the plugins' types. A range new enough is reused as written ("catalog:test",
 * "^5.90.0"); a pnpm catalog entry on the same major but too old (vite ^8.3.6
 * when Start's build needs 8.4.1) is raised, and the app takes the catalog ref.
 */
export function workspaceVersions(app: StartApp): { versions: Record<string, string>; raise: CatalogRaise[] } {
  const wanted = Object.assign({}, ...Object.values(VERSIONS)) as Record<string, string>;
  const versions: Record<string, string> = {};
  const raise: CatalogRaise[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    if (pkg.dir === app.dir) continue;
    for (const [name, version] of Object.entries(wanted)) {
      if (versions[name]) continue;
      const declaration = pkg.declaration(name);
      const min = declaration?.minVersion();
      if (!declaration || !min) continue;
      const sameMajor = versionParts(min)[0] === versionParts(version)[0];
      if (atLeast(min, version) || (sameMajor && SAME_MAJOR.has(name))) {
        versions[name] = declaration.range;
      } else if (sameMajor && declaration.catalog) {
        versions[name] = declaration.range;
        raise.push({ file: declaration.catalog.file, catalog: declaration.catalog.name, name, range: `^${version}` });
      }
    }
  }
  return { versions, raise };
}

/** pnpm-workspace.yaml with each catalog entry in `raise` set to its new range. Line-based: the file keeps its comments. */
export function raiseCatalogEntries(text: string, raise: CatalogRaise[]): string {
  const lines = text.split("\n");
  for (const { catalog, name, range } of raise) {
    const header = catalog === "default" ? /^catalog:\s*$/ : new RegExp(`^\\s+["']?${catalog.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']?:\s*$`);
    const start = lines.findIndex((line, i) => header.test(line) && (catalog === "default" || lines.slice(0, i).some((l) => /^catalogs:\s*$/.test(l))));
    if (start < 0) continue;
    const indent = lines[start]!.match(/^\s*/)![0].length;
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.trim() && line.match(/^\s*/)![0].length <= indent) break;
      const entry = line.match(/^(\s+)(["']?)([^"':]+)\2:\s*(.*)$/);
      if (entry?.[3] === name) {
        lines[i] = `${entry[1]}${entry[2]}${name}${entry[2]}: ${range}`;
        break;
      }
    }
  }
  return lines.join("\n");
}

/**
 * The app's dependencies that import next/* themselves (they list next as a
 * peer): those in `nextPeers` (from the lockfile, as workflow.ts reads it), else
 * read from installed packages, the app's node_modules then the root's.
 */
function importersOfNext(app: StartApp, pkg: Record<string, any>, nextPeers?: readonly string[]): string[] {
  const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies };
  // Workspace packages are symlinks, which files doesn't follow; their source goes through Vite already.
  const names = Object.keys(deps).filter((name) => name !== "next" && !/^(workspace|link|file):/.test(deps[name]!));
  if (nextPeers) return names.filter((name) => nextPeers.includes(name));
  return names.filter((name) => {
    try {
      const manifest = [inApp(app, `node_modules/${name}/package.json`), `node_modules/${name}/package.json`].find((f) => files.exists(f));
      return Boolean(manifest && JSON.parse(files.read(manifest)).peerDependencies?.next);
    } catch {
      // A package linked in from outside the target.
      return false;
    }
  });
}

/** The @tailwindcss/postcss range the app or a package of its workspace declares, when the app has a PostCSS config. */
function tailwindPostcss(app: StartApp): string | null {
  if (!["postcss.config.mjs", "postcss.config.js", "postcss.config.cjs", "postcss.config.ts", ".postcssrc.json"].some((f) => files.exists(inApp(app, f)))) return null;
  const packages = dependencies().packages({ all: true });
  const own = packages.find((p) => p.dir === app.dir)?.declaration("@tailwindcss/postcss");
  const declaration = own ?? packages.map((p) => p.declaration("@tailwindcss/postcss")).find(Boolean);
  return declaration?.range ?? null;
}

/**
 * next.config to vite.config.ts + app.config.ts, the server and router
 * entries, package.json and tsconfig.json. `code` is what rewriteAppCode returned.
 * `nextPeers` names the packages that list next as a peer (see importersOfNext).
 */
export function rewriteAppConfig(app: StartApp, code: AppCode = { instrumentation: null, actionModules: [] }, nextPeers?: readonly string[]) {
  const { instrumentation } = code;
  // Replaces a JSON file's whole content (tsconfig.json may hold comments, which the rewrite drops).
  const rewriteJson = (path: string, text: string) => {
    const root = parse({ text: files.read(path), path }).root();
    return replace(root.children().find((c) => c.isNamed()) ?? root, text);
  };
  const at = (path: string) => inApp(app, path);
  const aliases: Record<string, string> = {};
  for (const [specifier, target] of Object.entries(MODULE_MAP)) {
    if ("support" in target) aliases[specifier] = `${SUPPORT_DIR}/${Object.keys(supportFiles).find((p) => p.replace(/\.tsx?$/, "") === target.support)}`;
  }
  const packageAliases = Object.fromEntries(Object.entries(MODULE_MAP).flatMap(([specifier, target]) => ("module" in target ? [[specifier, target.module]] : [])));
  const changes = [];
  let facts: ConfigFacts = { lingui: false, reactCompiler: false, workflow: false, dropped: [], unknown: [] };
  let buildStatements: string[] = [];
  let buildImports: string[] = [];
  if (app.configFile) {
    const config = nextModel().configOf(app.configFile);
    if (!config) throw new Error(`${app.configFile}: the Next.js model found no config in it`);
    const migrated = migrateNextConfig(config.node.getRoot().root(), config.node, config.wrappers, `./${SUPPORT_DIR}/next/request`);
    facts = migrated.facts;
    buildStatements = migrated.buildStatements;
    buildImports = migrated.buildImports;
    changes.push(deleteFile(app.configFile), createFile(at("app.config.ts"), migrated.appConfig));
  } else {
    changes.push(createFile(at("app.config.ts"), `import type { NextConfig } from "./${SUPPORT_DIR}/next/request";\n\nexport default {} satisfies NextConfig;\n`));
  }
  const pkg = JSON.parse(files.read(app.manifest));
  // Start's Vite plugin is ESM only, and Vite loads vite.config.ts as CommonJS in a package that isn't "type": "module".
  const viteConfig = at(pkg.type === "module" ? "vite.config.ts" : "vite.config.mts");
  facts = { ...facts, lingui: Boolean(pkg.dependencies?.["@lingui/core"] && files.exists(at("lingui.config.js"))) || facts.lingui, tailwind: tailwindPostcss(app) };
  // tsconfig.json may hold comments and trailing commas.
  const tsconfig = at("tsconfig.json");
  const tsconfigText = files.exists(tsconfig) ? files.read(tsconfig) : "{}";
  const tsconfigPaths: Record<string, string[]> = parseJsonc(tsconfigText).compilerOptions?.paths ?? {};
  const workspace = workspaceVersions(app);
  const assets = findAssetReads(app.dir);
  // Relative to vite.config.ts, extension kept: the build matches modules by their resolved path.
  const fromConfig = (path: string) => relativePath(viteConfig, path);
  // fonts.css (writeStartRoutes) serves Geist from the geist package's files, which its exports don't include.
  const fontsCssFile = at(`${SUPPORT_DIR}/next/fonts.css`);
  const geistFonts = files.exists(fontsCssFile) && files.read(fontsCssFile).includes(GEIST_FONTS_PREFIX);
  const proxyFile = ["src/proxy.ts", "proxy.ts", "src/middleware.ts", "middleware.ts"].find((f) => files.exists(at(f)));
  // src/server.ts imports the proxy relative to src/.
  const proxyImport = proxyFile ? (proxyFile.startsWith("src/") ? `./${proxyFile.slice(4)}` : `../${proxyFile}`).replace(/\.ts$/, "") : "./proxy";
  changes.push(
    createFile(viteConfig, viteConfigText({ facts, buildStatements, buildImports, aliases, packageAliases, tsconfigPaths, nitroPlugins: [`${SUPPORT_DIR}/runtime-env.ts`, ...(instrumentation ? [instrumentation] : [])], inlinedReads: assets.inlined.map((read) => ({ ...read, module: fromConfig(read.module), file: fromConfig(read.file) })), extraAliases: geistFonts ? [geistFontsAlias] : [] })),
    createFile(
      at(`${START_SRC}/server.ts`),
      serverEntryText(Boolean(proxyFile), code.actionModules.map((m) => relativePath(`${START_SRC}/server.ts`, m).replace(/\.[jt]sx?$/, ""))).replace('"./proxy"', JSON.stringify(proxyImport)),
    ),
    createFile(at(`${START_SRC}/router.tsx`), routerText),
    rewriteJson(app.manifest, JSON.stringify(migratePackageJson(pkg, facts, REMOVED_PACKAGES, workspace.versions), null, 2)),
  );
  for (const file of new Set(workspace.raise.map((r) => r.file))) {
    const root = parse({ text: files.read(file), path: file }).root();
    changes.push(replace(root, raiseCatalogEntries(files.read(file), workspace.raise.filter((r) => r.file === file))));
  }
  if (files.exists(tsconfig)) changes.push(rewriteJson(tsconfig, JSON.stringify(migrateTsconfig(parseJsonc(tsconfigText), aliases), null, 2)));
  if (files.exists(at("next-env.d.ts"))) changes.push(deleteFile(at("next-env.d.ts")));
  const flagged = [...assets.flagged];
  const vitestConfig = ["vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs"].map(at).find((f) => files.exists(f));
  if (vitestConfig) {
    const text = files.read(vitestConfig);
    const migrated = migrateVitestConfig(text, nextAliasLines(aliases), importersOfNext(app, pkg, nextPeers));
    if (migrated === null) flagged.push({ file: vitestConfig, why: "tests still resolve next/* to Next.js; add vite.config.ts's next/* aliases to this config" });
    else changes.push(replace(parse({ text, path: vitestConfig }).root(), migrated));
  }
  commitChanges(changes);
  return { dropped: facts.dropped, unknown: facts.unknown, inlinedFiles: assets.inlined.map((r) => `${r.module}: ${r.file}`), flagged };
}

/**
 * Moves one Next.js 16 app router app to TanStack Start (Router + Query), in
 * one step (Dockerfiles aside: they need a forEachFile step, as workflow.ts runs): `await step("Next.js to TanStack Start", () => migrateFromNextToStart(params))`.
 * The app is `options.app`, else the target's only Next.js 16 app.
 */
export function migrateFromNextToStart(options: MigrateOptions = {}) {
  const app = findStartApp(options);
  const plan = planStartRoutes(app);
  const routes = writeStartRoutes(app, plan);
  const code = rewriteAppCode(app, plan);
  const tests = rewriteRouterTests(app);
  const config = rewriteAppConfig(app, code);
  return { app: app.dir, ...routes, ...config, routerTests: tests.routerTests, flagged: [...routes.flagged, ...tests.flagged, ...config.flagged] };
}
