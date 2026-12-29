import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

import { findAssetReads, unresolvedAssetWorkspaces, workspacePackageSources, type Flag } from "./assets.ts";
import { boundaryLockfiles } from "./boundary-lockfiles.ts";
import { configMembers, configOptionOf, configPluginProof, configProofProblem, configRequire, readConfig, spreadKeys } from "./config.ts";
import { unknownFact, type UnknownFact } from "./facts.ts";
import { geistPackaged, scanFonts, type FontScan } from "./fonts.ts";
import { DEFAULT_PAGE_EXTENSIONS, type Segment } from "./paths.ts";
import { MAJOR, appOf, findApps, supportedNextConfig } from "./project.ts";
import { findRoutes } from "./read.ts";
import { readRouteModule, type PackageBoundary, type RouteModule } from "./route-module.ts";
import { accessedProperty, fileOf, findExports, languageOfPath, nextImportOf, parseFile, propertyName } from "./syntax.ts";

/** One Next.js app router app, as the readers below take it. Paths are relative to the target. */
export interface AppRouterApp {
  /** The app's package directory: `.` or `apps/web`. */
  dir: string;
  manifest: string;
  configFile: string | null;
  /** The effective ancestor config; never owned by the selected app. */
  inheritedConfigFile?: string | null;
  /** `app` or `src/app` under the app's directory. */
  appDir: string;
  /** True when the app's code lives under `src/`. */
  hasSrc: boolean;
  /** If set, extension-sensitive inventory is provisional and may omit routes or conventions. */
  pageExtensionsUnknown: UnknownFact | null;
  pageExtensionsAssumed?: UnknownFact | null;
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
 * the same apps as `getAppRouterApp()`, so a workflow can pick one when there are several.
 */
export function getAppRouterApps(): string[] {
  return nextAppRouterApps().map((a) => a.dir).sort();
}

/**
 * The Next.js 16 app router app at `wanted`, else the target's only one. An app whose version
 * can't be read counts: inside a pnpm workspace it may declare `next: "catalog:"`, and the
 * catalog is outside a target that is the app's own directory.
 */
export function getAppRouterApp(wanted?: string): AppRouterApp {
  const apps = nextAppRouterApps();
  const dir = typeof wanted === "string" && wanted ? wanted.replace(/^\.\/|\/$/g, "") : undefined;
  const found = dir ? apps.find((a) => a.dir === dir) : apps.length === 1 ? apps[0] : undefined;
  if (!found) {
    if (!dir && !apps.length) throw new Error(`No Next.js ${MAJOR} app router app in the target: an app's package.json declares next ${MAJOR} and it has an app/ or src/app/ folder. Point -t at the directory that holds the app's package.json (an app that is its own repository) or at a monorepo's root, not at a folder inside the app such as src`);
    const list = apps.map((a) => a.dir).join(", ") || "none";
    throw new Error(dir ? `No Next.js ${MAJOR} app router app at ${wanted} (found: ${list})` : `Pass --param app=<dir> to pick one Next.js ${MAJOR} app router app (found: ${list})`);
  }
  const parent = (dir: string) => dir.slice(0, dir.lastIndexOf("/") + 1);
  if (found.pagesDir && parent(found.pagesDir) !== parent(found.appDir!)) {
    throw new Error(`${found.dir}: Next.js requires app and pages directories at the same level; found ${found.appDir} and ${found.pagesDir}`);
  }
  return { dir: found.dir, manifest: found.manifest, configFile: found.configFile,
    ...(found.inheritedConfigFile ? { inheritedConfigFile: found.inheritedConfigFile } : {}),
    appDir: found.appDir!, hasSrc: found.appDir === inApp(found, "src/app"), pageExtensionsUnknown: found.pageExtensionsUnknown, pageExtensionsAssumed: found.pageExtensionsAssumed ?? null };
}

export function getAppRouterFiles(app: AppRouterApp): AppRouterFile[] {
  return findRoutes(app.manifest, { checkVersion: false })
    .filter((route) => route.app === app.dir && route.router === "app")
    .map(({ node: _node, app: _app, ...route }: { node?: unknown; app: string } & AppRouterFile) => route);
}

/** Experimental global 404 convention candidates, regardless of whether the option enables them. */
export function getGlobalNotFoundFiles(app: AppRouterApp): string[] {
  const { pageExtensions, pageExtensionsUnknown, pageExtensionsAssumed } = appOf(app.manifest, { checkVersion: false });
  const extensions = pageExtensionsUnknown || pageExtensionsAssumed ? DEFAULT_PAGE_EXTENSIONS : pageExtensions;
  return extensions.map(ext => `${app.appDir}/global-not-found.${ext}`).filter(file => files.exists(file));
}

/** Layout modules containing an actual JSX `<html>` element, not a comment or string. */
export function getDocumentLayouts(app: AppRouterApp): string[] {
  return getAppRouterFiles(app)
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

const RENDERED_KINDS = ["page", "layout", "route", "loading", "error", "not-found", "default"];

/** Classify runtime packages without executing their entries, even on a lockfile-only run. */
function boundaryPackages(app: AppRouterApp, flags: Flag[]) {
  type Manifest = { exports?: unknown; dependencies?: object; peerDependencies?: object; optionalDependencies?: object };
  const manifests = new Map<string, Manifest | null>();
  const readManifest = (path: string) => {
    if (!manifests.has(path)) {
      try {
        const value: unknown = files.exists(path) ? JSON.parse(files.read(path)) : null;
        manifests.set(path, value && typeof value === "object" && !Array.isArray(value) ? value as Manifest : null);
      } catch {
        manifests.set(path, null);
      }
    }
    return manifests.get(path);
  };
  const manifestOf = (from: string, name: string) => {
    const dirs = from.split("/").slice(0, -1);
    for (;;) {
      const path = [...dirs, "node_modules", name, "package.json"].join("/");
      const manifest = readManifest(path);
      if (manifest) return { manifest, path };
      if (!dirs.length) return null;
      dirs.pop();
    }
  };
  let lockfiles: ReturnType<typeof boundaryLockfiles> | undefined;
  const installedClosure = (from: string, name: string, seen: Set<string>): "server-only" | "complete" | "incomplete" => {
    if (name === "server-only") return "server-only";
    const found = manifestOf(from, name);
    if (!found) return "incomplete";
    if (seen.has(found.path)) return "complete";
    seen.add(found.path);
    const { manifest, path } = found;
    let status: "complete" | "incomplete" = "complete";
    for (const dep of Object.keys({
      ...manifest.dependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies,
    })) {
      const child = installedClosure(path, dep, seen);
      if (child === "server-only") return child;
      if (child === "incomplete") status = child;
    }
    return status;
  };
  const hasReactServerCondition = (target: unknown): boolean =>
    Boolean(target && typeof target === "object" &&
      Object.entries(target).some(([key, value]) => key === "react-server" || hasReactServerCondition(value)));
  const virtualStore = new Map<string, Manifest[]>();
  const pnpmCopies = (name: string) => {
    let copies = virtualStore.get(name);
    if (!copies) {
      // The CLI deliberately doesn't follow symlinks, including pnpm's
      // workspace node_modules links. Read the physical, gitignored pnpm manifests instead.
      // The 2.2 types don't declare the option; that engine already includes ignored files.
      const folder = `${name.replace("/", "+")}@*`;
      copies = (files.list as (glob: string, options: { includeIgnored: true }) => string[])(
        `node_modules/.pnpm/${folder}/node_modules/${name}/package.json`, { includeIgnored: true },
      )
        .flatMap(path => readManifest(path) ?? []);
      virtualStore.set(name, copies);
    }
    return copies;
  };
  return (from: string, specifier: string, client = false): ReturnType<PackageBoundary> => {
    const name = /^(?:@[\w.-]+\/)?[\w-][\w.-]*(?=\/|$)/.exec(specifier)?.[0];
    if (!name) return undefined;
    // React's browser entry and these Next APIs are deliberately isomorphic or
    // replaced by the migration; conditional exports alone don't imply otherwise.
    if (/^(?:react(?:\/(?:jsx-runtime|jsx-dev-runtime))?|react-dom(?:\/client)?|next-intl(?:\/navigation)?|next\/(?:navigation|link|image|script|dynamic|font\/(?:google|local)))(?:\.js)?$/.test(specifier)) return undefined;
    const direct = manifestOf(from, name)?.manifest;
    const candidates = direct ? [direct] : pnpmCopies(name);
    // An ambiguous store path is only positive when all available copies agree.
    // A `react-server` export condition means the package gives Server Components something else than it gives the
    // browser. Imported from a Server Component (a loading file without "use client"), the code that moves to the
    // browser was written against that other entry. Imported from a Client Component module it says nothing:
    // Next.js already bundles that import for the browser with the browser's entry, as Vite will (a form or
    // data-fetching library with a reduced server entry is the usual case).
    if (!client && candidates.length && candidates.every(pkg => hasReactServerCondition(pkg.exports))) return "server-only";
    const installed = installedClosure(from, name, new Set());
    if (installed === "server-only") return installed;
    lockfiles ??= boundaryLockfiles(app.manifest);
    if (lockfiles.packages.has(name)) return "server-only";
    if (installed === "complete") return undefined;
    if (lockfiles.flags.length) {
      for (const flag of lockfiles.flags) if (!flags.includes(flag)) flags.push(flag);
      return { incomplete: lockfiles.flags.map(flag => flag.file === app.manifest
        ? "a root lockfile is missing"
        : `${flag.file} couldn't be read`).join("; ") };
    }
    return "unverified";
  };
}

/**
 * What each page, layout, boundary and route handler of the app exports, by file. A module that
 * re-exports its component (`export { default } from "../projects/page"`) takes the component's
 * facts from the module that declares it; its metadata and the rest are its own.
 */
export function getRouteModules(app: AppRouterApp): Record<string, RouteModule> {
  return getRouteModuleInventory(app).modules;
}

/** The same module facts, plus diagnostics from any browser-boundary package scan. */
export function getRouteModuleInventory(app: AppRouterApp): { modules: Record<string, RouteModule>; boundaryFlags: Flag[] } {
  const boundaryFlags: Flag[] = [];
  const packageBoundary = boundaryPackages(app, boundaryFlags);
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
  for (const route of getAppRouterFiles(app)) {
    if (!RENDERED_KINDS.includes(route.kind)) continue;
    const file = route.file;
    if (!/\.[cm]?[jt]sx?$/.test(file)) {
      const facts = readRouteModule(parse({ text: "", path: `${file}.ts` }).root(), file, resolve);
      facts.unknownExports.push({ file, line: 1, why: "route uses an extension whose compiler output is unknown" });
      modules[file] = facts;
    } else {
      modules[file] = readRouteModule(rootOf(file), file, resolve, ["loading", "error", "not-found"].includes(route.kind), packageBoundary);
    }
  }
  return { modules, boundaryFlags };
}

/** The parallel route slots next to each layout, by layout file: `modal` for an `@modal` folder. */
export function getParallelSlots(app: AppRouterApp): Record<string, string[]> {
  const slots: Record<string, string[]> = {};
  for (const route of getAppRouterFiles(app)) {
    if (route.kind !== "layout") continue;
    const dir = route.file.split("/").slice(0, -1).join("/");
    slots[route.file] = [...new Set(files.list(`${dir}/@*/**`).map((f) => f.slice(dir.length + 2).split("/")[0]!))];
  }
  return slots;
}

/** A robots, sitemap or manifest metadata file and its route. */
export interface MetadataFile {
  name: "robots" | "sitemap" | "manifest";
  file: string;
  path: string;
  contentType: string;
  /** A text asset rather than a module that returns a metadata value. */
  static?: true;
  /** Static metadata under an unsupported routing convention is still reported. */
  unsupported?: string;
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

export function getMetadataFiles(app: AppRouterApp): MetadataFile[] {
  const { pageExtensions } = appOf(app.manifest, { checkVersion: false });
  const root = METADATA_FILES.flatMap((route): MetadataFile[] => {
    const staticPaths = route.name === "manifest" ? [route.path, "/manifest.json"] : [route.path];
    const assets: MetadataFile[] = staticPaths.flatMap(path => {
      const file = `${app.appDir}${path}`;
      return files.exists(file)
        ? [{ ...route, path, file, static: true, async: false, perId: false }]
        : [];
    });
    const file = pageExtensions
      .filter(ext => /\b[jt]sx?$/.test(ext))
      .map((ext) => `${app.appDir}/${route.name}.${ext}`).find((f) => files.exists(f));
    if (assets.some(asset => asset.path === route.path)) {
      if (route.name === "robots" && file)
        return assets.map(asset => ({
          ...asset, unsupported: `${asset.file} and ${file} both serve ${route.path} in Next.js; keep either the file or the module and rerun`,
        }));
      return assets;
    }
    if (!file) return assets;
    const root = parse({ path: file, text: files.read(file) }).root();
    const exports = findExports(root);
    const def = exports.find(entry => entry.name === "default");
    return [
      ...assets,
      {
        ...route,
        file,
        perId: exports.some(entry => entry.name === "generateSitemaps") ||
          root.children().some(child => child.kind() === "export_statement" && child.children().some(c => c.kind() === "*")),
        async: metadataMayReturnPromise(def?.functionNode),
      },
    ];
  });
  const sitemap = METADATA_FILES[1];
  const nested = files.list(`${app.appDir}/**/sitemap.xml`).flatMap((file): MetadataFile[] => {
    const dirs = file.slice(app.appDir.length + 1).split("/").slice(0, -1);
    if (!dirs.length || dirs.some(dir => dir.startsWith("_"))) return [];
    const unsupported = dirs.some(dir => dir.startsWith("[") || dir.startsWith("@") || /^\(\.{1,3}\)/.test(dir));
    const path = `/${[...dirs.filter(dir => !/^\(.*\)$/.test(dir)), "sitemap.xml"].join("/")}`;
    return [{ ...sitemap, file, path, static: true, async: false, perId: false,
      ...(unsupported ? { unsupported: "static sitemap under dynamic routing, a slot or an intercept needs a manual route" } : {}),
    }];
  });
  return [...root, ...nested];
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

/** An image file or module, and the metadata key its image fills. */
export interface ImageFile {
  name: "opengraph-image" | "twitter-image" | "icon" | "apple-icon" | "favicon";
  key: "openGraph" | "twitter" | "icon" | "apple" | "favicon";
  file: string;
  /** The folders from the app directory to the file, as written. */
  dirs: string[];
  /** Under a catch-all, or with `generateImageMetadata`: one image per id or path. */
  perId: boolean;
  asset?: { leaf: string; contentType: string; alt?: string };
}

const IMAGE_FILES = [
  { name: "opengraph-image", key: "openGraph", extensions: ["jpg", "jpeg", "png", "gif"] },
  { name: "twitter-image", key: "twitter", extensions: ["jpg", "jpeg", "png", "gif"] },
  { name: "icon", key: "icon", extensions: ["ico", "jpg", "jpeg", "png", "svg"] },
  { name: "apple-icon", key: "apple", extensions: ["jpg", "jpeg", "png"] },
  { name: "favicon", key: "favicon", extensions: ["ico"] },
] as const;

const IMAGE_ROUTE_TYPES: Record<string, string> = {
  ico: "image/x-icon", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", svg: "image/svg+xml",
  gif: "image/gif",
};

/** Next suffixes grouped metadata (but not sitemaps) with a hash of the original directory. */
function metadataImageLeaf(dirs: string[], stem: string, ext: string): string {
  if (!dirs.some(dir => /^\(.*\)$/.test(dir))) return `${stem}.${ext}`;
  const dirname = `/${dirs.join("/")}`;
  let hash = 5381;
  for (let i = 0; i < dirname.length; i++) hash = (hash * 33 + dirname.charCodeAt(i)) | 0;
  return `${stem}-${(hash >>> 0).toString(36).slice(0, 6)}.${ext}`;
}

export function getImageFiles(app: AppRouterApp): ImageFile[] {
  const out: ImageFile[] = [];
  const { pageExtensions } = appOf(app.manifest, { checkVersion: false });
  const extensions = pageExtensions.filter(ext => /\b[jt]sx?$/.test(ext));
  for (const file of files.list(`${app.appDir}/**/*`).sort()) {
    const leaf = file.split("/").at(-1)!;
    const dirs = file.slice(app.appDir.length + 1).split("/").slice(0, -1);
    if (dirs.some(dir => dir.startsWith("_"))) continue;
    const [stem, ext] = leaf.split(".");
    const asset = ext && IMAGE_FILES.find(shape => {
      if (!shape.extensions.some(extension => ext === extension) || leaf !== `${stem}.${ext}`) return false;
      if (shape.name === "favicon") return !dirs.length && stem === shape.name;
      return stem === shape.name || new RegExp(`^${shape.name}\\d$`).test(stem ?? "");
    });
    if (asset && stem && ext) {
      const altFile = file.slice(0, -ext.length) + "alt.txt";
      const alt = ["openGraph", "twitter"].includes(asset.key) && files.exists(altFile)
        ? files.read(altFile).trim() : undefined;
      out.push({
        name: asset.name, key: asset.key, file, dirs,
        perId: dirs.some(dir => dir.startsWith("[") || dir.startsWith("@") || /^\(\.{1,3}\)/.test(dir)),
        asset: { leaf: metadataImageLeaf(dirs, stem, ext), contentType: IMAGE_ROUTE_TYPES[ext]!, ...(alt ? { alt } : {}) },
      });
      continue;
    }
    const image = IMAGE_FILES.find(f => f.name !== "favicon" && extensions.some(ext => leaf === `${f.name}.${ext}`));
    if (!image || dirs.some(dir => dir.startsWith("@"))) continue;
    const root = parse({ path: file, text: files.read(file) }).root();
    const perId = dirs.some((d) => d.startsWith("[..") || d.startsWith("[[..")) ||
      findExports(root).some(entry => entry.name === "generateImageMetadata") ||
      root.children().some(child => child.kind() === "export_statement" && child.children().some(c => c.kind() === "*"));
    out.push({ name: image.name, key: image.key, file, dirs, perId });
  }
  return out;
}

/**
 * The app's own modules: JS and TS under the app, without
 * installed packages, build output, next.config, and anything under the directories in `outside`.
 */
export function getSourceFiles(app: AppRouterApp, options: { outside?: readonly string[]; mdx?: boolean } = {}): string[] {
  const descendants = dependencies().packages({ all: true })
    .map(pkg => pkg.dir)
    .filter(dir => dir !== app.dir && (app.dir === "." || dir.startsWith(`${app.dir}/`)));
  const skip = [...descendants, ...(options.outside ?? [])].map((dir) => `${dir.replace(/\/$/, "")}/`);
  return files.list(inApp(app, `**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts${options.mdx ? ",mdx" : ""}}`)).filter(
    (path) => !skip.some((dir) => path.startsWith(dir)) &&
      !/(^|\/)(node_modules|\.next|\.output|\.git)\//.test(path) &&
      !/^(?:next\.config\.|(?:dist|build|coverage|public)\/)/.test(fromApp(app, path)),
  );
}

/** Compiler-visible app and dependency sources, plus MDX whose JSX needs separate treatment. */
export function getStyleSources(app: AppRouterApp, outside: readonly string[]): string[] {
  return [...new Set([...getSourceFiles(app, { outside, mdx: true }), ...workspacePackageSources(app.dir, { mdx: true })])];
}

/** Whether the app's package.json says `"type": "module"`: Node then loads its `.js` and `.ts` files as ES modules. */
export function usesEsModules(app: AppRouterApp): boolean {
  return JSON.parse(files.read(app.manifest)).type === "module";
}

export type ConventionFile = string | (UnknownFact & { candidates: string[] }) | null;

/** The request boundary file, relative to the app, at the same level as its app directory. */
export function getProxyFile(app: AppRouterApp): ConventionFile {
  const found = conventionFiles(app, ["proxy", "middleware"]);
  return selectConvention(app, found, "Next.js only allows one request boundary");
}

/** Copy a value understood by Next's extractExportedConstValue, preserving literal escapes. */
function staticConst(node: SgNode | null): string | null {
  if (!node) return null;
  const children = node.children().filter(child => child.isNamed() && child.kind() !== "comment");
  switch (node.kind()) {
    case "string":
    case "true":
    case "false":
    case "null":
    case "regex":
      return node.text();
    case "number":
      return node.text().endsWith("n") ? null : node.text();
    case "identifier":
    case "undefined":
      return node.text() === "undefined" ? "void 0" : null;
    case "template_string":
      return children.some(child => child.kind() === "template_substitution") ? null : node.text();
    // Next 16.4.6 accepts TS assertions but not ParenthesisExpression, even inside a matcher.
    case "parenthesized_expression":
      throw new Error(`${fileOf(node)}:${node.range().start.line + 1}: Next.js 16.4.6 cannot build this app with a parenthesized value in the exported proxy/middleware config (Webpack or Turbopack). Write the matcher directly, for example export const config = { matcher: ["/secret"] }, with no parentheses around the object or its values. Nothing was written`);
    case "as_expression":
    case "satisfies_expression":
      return staticConst(children[0] ?? null);
    case "type_assertion":
      return staticConst(children.at(-1) ?? null);
    case "array": {
      // Keep commas for holes, which Next reads as undefined.
      const elements = node.children().filter(child => child.kind() !== "comment").map(child =>
        child.isNamed() ? staticConst(child) : child.text());
      return elements.some(element => element === null) ? null : elements.join("");
    }
    case "object": {
      const properties: string[] = [];
      for (const child of children) {
        if (child.kind() !== "pair") return null;
        const key = child.field("key");
        const value = staticConst(child.field("value"));
        if (!key || !["property_identifier", "string"].includes(String(key.kind())) || value === null) return null;
        properties.push(`${key.text()}:${value}`);
      }
      return `{${properties.join(",")}}`;
    }
    default:
      return null;
  }
}

/** The selected request module's handler name and static config; never read its runtime config. */
export function getProxyModule(file: string): { handler: "proxy" | "middleware"; config: string | null; flag: Flag | null; rewriteLines?: number[] } {
  const handler = file.split("/").at(-1)!.startsWith("middleware.") ? "middleware" : "proxy";
  const root = parse({ path: file, text: files.read(file), language: languageOfPath(file) ?? "tsx" }).root();
  // Let the app's compiler diagnose invalid syntax rather than claiming the export is absent.
  const pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    const children = node.children();
    if (node.kind() === "ERROR" || (!children.length && node.kind() !== "program" && node.text() === ""))
      return { handler, config: null, flag: null };
    pending.push(...children);
  }
  const exports = findExports(root, { runtimeOnly: true }).filter(entry =>
    !/^(?:interface_declaration|type_alias_declaration)$/.test(entry.valueNode?.kind() ?? ""));
  const cannotBeHandler = new Set([
    "array", "class", "class_declaration", "false", "null", "number", "object",
    "regex", "string", "template_string", "true", "undefined",
  ]);
  const mayBeHandler = (value: SgNode | null) => {
    let node = value;
    while (node && ["as_expression", "satisfies_expression", "parenthesized_expression", "type_assertion"].includes(String(node.kind()))) {
      const children = node.children().filter(child => child.isNamed() && child.kind() !== "comment");
      node = (node.kind() === "type_assertion" ? children.at(-1) : children[0]) ?? null;
    }
    // Re-exports and computed values cannot be proven here. The generated pipeline
    // requires a function at startup; it must never fall through with no handler.
    return !node || !cannotBeHandler.has(String(node.kind()));
  };
  if (!exports.some(entry => (entry.name === handler || entry.name === "default") && mayBeHandler(entry.valueNode)))
    throw new Error(`${file}: Next.js requires a named ${handler} or default request handler export. Nothing was written`);

  const entry = exports.find(entry => entry.name === "config");
  const declaration = entry?.node.field("declaration");
  const config = declaration?.kind() === "lexical_declaration" && declaration.child(0)?.text() === "const"
    ? staticConst(entry?.valueNode ?? null) : null;
  const flag = config === null && (entry || root.children().some(child => child.kind() === "export_statement" && child.child(1)?.kind() === "*"))
    ? { file, line: (entry?.node.range().start.line ?? 0) + 1, why: "config.matcher is not a statically readable, directly exported const config; the request boundary matches all paths, as in Next.js" }
    : null;
  const rewriteLines: number[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (accessedProperty(callee) !== "rewrite") continue;
    const receiver = callee?.field("object");
    const binding = receiver && nextImportOf(receiver);
    if (binding?.module === "next/server" && binding.imported === "NextResponse")
      rewriteLines.push(call.range().start.line + 1);
  }
  return { handler, config, flag, ...(rewriteLines.length ? { rewriteLines } : {}) };
}

/** The instrumentation file, relative to the target; null without one. */
export function getInstrumentationFile(app: AppRouterApp): ConventionFile {
  const found = conventionFiles(app, ["instrumentation"]);
  const file = selectConvention(app, found, "multiple instrumentation files; cannot select one");
  return typeof file === "string" ? inApp(app, file) : file;
}

function conventionFiles(app: AppRouterApp, names: readonly string[]): string[] {
  const { pageExtensions, pageExtensionsUnknown, pageExtensionsAssumed, pagesDir, appDir } = appOf(inApp(app, "package.json"), { checkVersion: false });
  const extensions = pageExtensionsUnknown || pageExtensionsAssumed ? DEFAULT_PAGE_EXTENSIONS : pageExtensions;
  // Next builds conventions next to pages/ if it exists, otherwise next to app/.
  const prefix = [inApp(app, "src/pages"), inApp(app, "src/app")].includes(pagesDir ?? appDir ?? "") ? "src/" : "";
  return [...new Set(names.flatMap(name => extensions.map(ext => `${prefix}${name}.${ext}`)))]
    .filter(file => files.exists(inApp(app, file)));
}

function selectConvention(app: AppRouterApp, found: string[], why: string): ConventionFile {
  const candidates = found.map(file => inApp(app, file));
  if (app.pageExtensionsUnknown) return { ...app.pageExtensionsUnknown, candidates };
  if (found.length > 1) return { ...unknownFact(candidates[0]!, 1, why), candidates };
  return found[0] ?? null;
}

/** Where next.config keeps its config object, and the plugins wrapped around it. */
export type NextConfigObject = {
  file: string;
  wrappers: string[];
  /** Unreadable config, dynamic pageExtensions, or spreads/computed keys. */
  unknownOptions: { line: number; why: string; option?: string; dataOnly?: boolean }[];
} & ({ kind: "object"; start: number; end: number; members: { start: number; end: number }[] } | { kind: "unknown"; start: null; end: null });

/** next.config's exported object; null without a config file. */
export function getNextConfig(app: AppRouterApp): NextConfigObject | null {
  const file = app.configFile ?? app.inheritedConfigFile;
  if (!file) return null;
  const config = supportedNextConfig(file) ? readConfig(parseFile(file).root(), file) : null;
  if (!config) return {
    kind: "unknown", file, start: null, end: null, wrappers: [],
    unknownOptions: [{ line: 1, why: supportedNextConfig(file)
      ? "cannot identify a single static config object; phase-dependent or imported options are unknown"
      : "Next.js does not support this next.config extension" }],
  };
  const { start, end } = config.node.range();
  const members = configMembers(config.node);
  // Keep evaluation order even for members flattened out of an earlier local
  // spread. Only the last visible definition of each key can reach the output.
  const lastKnown = new Map<string, number>();
  for (const [index, member] of members.entries()) {
    const key = member.kind() === "shorthand_property_identifier"
      ? member : member.field("key") ?? member.field("name");
    const name = propertyName(key);
    if (name !== null) lastKnown.set(name, index);
  }
  // A retained method may still depend on an option the target drops. Prove
  // the complete data flow, not just the name of the enclosing option.
  let simple: boolean | undefined;
  const independentData = () => {
    const root = config.node.getRoot().root();
    const plugin = config.file === inApp(app, "next.config.ts") ? configPluginProof(root, app.dir, config) : null;
    return (!config.wrappers.length || !!plugin) && !app.pageExtensionsUnknown && !app.pageExtensionsAssumed &&
      !configProofProblem(root, undefined, configRequire(root), Boolean(plugin), plugin);
  };
  const unknownOptions = members.flatMap((member, index) =>
    (["spread_element", "computed_property_name"] as const).flatMap(kind =>
      (member.kind() === kind ? [member] : member.findAll({ rule: { kind } })).map(node => {
        // A spread of an imported object with known keys can only override those.
        const sets = member.kind() === "spread_element" ? spreadKeys(member) : null;
        const earlier = member.kind() === "spread_element"
          ? [...lastKnown].filter(([key, at]) => at < index && (!sets || sets.has(key))).map(([key]) => key).sort()
          : [];
        const warning = earlier.length ? `; this spread could override earlier options: ${earlier.join(", ")}` : "";
        const key = member.field("key") ?? member.field("name");
        // An opaque member or its own computed key isn't a subexpression of a known option.
        const option = key && key.id() !== node.id() ? propertyName(key) : null;
        return {
          line: node.range().start.line + 1,
          why: kind === "spread_element" ? `spread options are not evaluated (${node.text()})${warning}` : "computed option keys are not evaluated",
          ...(option === null ? {} : { option }),
          ...(option !== null && kind === "spread_element" && (simple ??= independentData()) ? { dataOnly: true } : {}),
        };
      }),
    ));
  const extensions = app.pageExtensionsUnknown;
  if (extensions && !extensions.why.startsWith("spread or computed")) {
    unknownOptions.push({ line: extensions.line, why: extensions.why });
  }
  unknownOptions.sort((a, b) => a.line - b.line);
  return {
    kind: "object", file: config.file, start: start.index, end: end.index,
    wrappers: config.wrappers, unknownOptions,
    members: members.filter(member => member.kind() !== "spread_element")
      .map(member => ({ start: member.range().start.index, end: member.range().end.index })),
  };
}

/**
 * The app's dependencies that import next/* themselves (they list next as a peer): those in
 * `nextPeers` when a lockfile step read them, else read from installed packages, the app's
 * node_modules then the root's.
 */
export function getPackagesImportingNext(app: AppRouterApp, nextPeers?: readonly string[]): string[] {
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

// Mirrors Next 16.5.2 turbopack-node/src/transforms/postcss.rs, in search order.
const POSTCSS_RC_SUFFIXES = ["", ".json", ".yaml", ".yml", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts"];
const POSTCSS_CONFIG_NAMES = [
  ...POSTCSS_RC_SUFFIXES.map(ext => `.postcssrc${ext}`),
  ...POSTCSS_RC_SUFFIXES.map(ext => `.config/postcssrc${ext}`),
  ...["js", "mjs", "cjs", "ts", "mts", "cts", "json"].map(ext => `postcss.config.${ext}`),
];

/** The enabled Tailwind PostCSS plugin's range, null for absence, or why it couldn't be determined. */
export function getPostcssTailwind(app: AppRouterApp): string | UnknownFact | null {
  const name = "@tailwindcss/postcss";
  const manifest = JSON.parse(files.read(app.manifest));
  const dirs = [app.dir];
  while (dirs.at(-1) !== ".") dirs.push(dirs.at(-1)!.split("/").slice(0, -1).join("/") || ".");
  // Turbopack only checks package.json in the starting directory, then walks
  // up looking for named config files.
  const file = Object.hasOwn(manifest, "postcss") ? app.manifest
    : dirs.flatMap(dir => POSTCSS_CONFIG_NAMES.map(name => inApp({ dir }, name))).find(path => files.exists(path));
  if (!file) return null;
  const unknown = (why: string, line = 1) => unknownFact(file, line, why);
  let plugins: unknown;
  if (languageOfPath(file)) {
    const root = parseFile(file).root();
    const cfg = readConfig(root, file);
    if (!cfg || cfg.wrappers.length || root.find({ rule: { kind: "ERROR" } })) {
      return unknown("cannot read a static PostCSS config object");
    }
    const option = configOptionOf(cfg, "plugins");
    const opaque = cfg.node.children().find(node =>
      (node.kind() === "spread_element" || (node.field("key") ?? node.field("name"))?.kind() === "computed_property_name") &&
      (!option || node.range().start.index > option.pairNode.range().start.index));
    if (opaque) return unknown("spread or computed PostCSS config entries may set plugins", opaque.range().start.line + 1);
    if (option && (option.value === undefined || option.node.find({ rule: { kind: "computed_property_name" } }))) {
      return unknown("cannot read the PostCSS plugin list statically", option.node.range().start.line + 1);
    }
    plugins = option?.value;
  } else {
    // Strict JSON is supported here; YAML, JSON5 and other formats are
    // deliberately reported rather than treated as disabling Tailwind.
    let config: unknown;
    try { config = file === app.manifest ? manifest.postcss : JSON.parse(files.read(file)); }
    catch { return unknown("cannot read the PostCSS config as JSON"); }
    if (!config || typeof config !== "object" || Array.isArray(config)) return unknown("PostCSS config is not an object");
    plugins = (config as Record<string, unknown>).plugins;
  }
  const enabled = Array.isArray(plugins)
    ? plugins.some(plugin => plugin === name || (Array.isArray(plugin) && plugin[0] === name))
    : plugins !== null && typeof plugins === "object" && Object.hasOwn(plugins, name) && Boolean((plugins as Record<string, unknown>)[name]);
  if (!enabled) return null;
  const packages = dependencies().packages({ all: true });
  const declaration = dirs.map(dir => packages.find(p => p.dir === dir)?.declaration(name)).find(Boolean);
  return declaration?.resolved ?? unknown(`cannot resolve the enabled ${name} package range`);
}

/**
 * The fonts the app loads through next/font and geist/font, in its own modules (`sources`) and in
 * the workspace packages it uses, whose shared brand font reaches the app's pages too.
 */
export function getFonts(app: AppRouterApp, sources: readonly string[]): FontScan {
  const geist = dependencies().packages({ all: true }).find((p) => p.dir === app.dir)?.declaration("geist");
  const scan = scanFonts([...sources, ...workspacePackageSources(app.dir)], { geistFiles: geistPackaged(geist && { minVersion: geist.minVersion(), acceptsNextMajor: geist.accepts("2.0.0") }) });
  scan.flagged.push(...unresolvedAssetWorkspaces(app.dir));
  return scan;
}

/** Runtime files Next.js can trace, in the app and the workspace packages it uses. */
export function getTracedAssetReads(app: AppRouterApp): ReturnType<typeof findAssetReads> {
  return findAssetReads(app.dir);
}
