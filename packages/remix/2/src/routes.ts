// The route tree of a Remix 2 app: the root route and the flat file routes
// under app/routes.

import { type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { asFunction, exportOf, fileOf, rootOf, stringValue } from "./ast.ts";
import { flatName, flatParent, flatPath, patternParams, type FlatName } from "./paths.ts";
import { detectVersion, type Version } from "./version.ts";

/** One route: the root route or a file route. */
export interface Route {
  /** The route module's root node. */
  node: SgNode;
  /** Remix's route id: `routes/users.$id`, or `root`. */
  id: string;
  /** The path relative to the parent route; null for index and pathless routes. */
  path: string | null;
  /** The full URL pattern: `/users/:id`. */
  fullPath: string;
  index: boolean;
  /** A pathless layout route (no path, not index), including the root route. */
  layout: boolean;
  /** `fs` (file route) or `root`. */
  source: "fs" | "root";
  /** Its module, relative to the target. */
  file: string;
  parentId: string | null;
  /** Params of `fullPath`, ancestors' included: `["id"]`; `"*"` for a splat. */
  params: string[];
  /** The route module's root node (the same as `node`). */
  moduleNode: SgNode;
  loaderNode: SgNode | null;
  actionNode: SgNode | null;
  clientLoaderNode: SgNode | null;
  clientActionNode: SgNode | null;
  /** The module's default export. */
  componentNode: SgNode | null;
  errorBoundaryNode: SgNode | null;
}

/** A route declaration the model saw and could not read, so the tree may be missing routes under it. */
export interface Skipped {
  node: SgNode;
  reason: string;
}

/** One app: a package that uses Remix, its version and its routes. */
export interface App {
  /** The package directory, relative to the target. */
  dir: string;
  version: Version;
  /** `app` by default, or the `appDirectory` the Vite or Remix config sets. Null when it has no root route. */
  appDirectory: string | null;
  routes: Route[];
  skipped: Skipped[];
}

/** One lazy app snapshot per package, owned by the model instance. */
export function appReader(checkVersion: boolean): (file: string) => App {
  const byFile = new Map<string, App>();
  const byDir = new Map<string, App>();
  return (file) => {
    const known = byFile.get(file);
    if (known) return known;

    const version = detectVersion(file, checkVersion);
    let app = byDir.get(version.dir);
    if (!app) {
      app = readApp(version);
      byDir.set(version.dir, app);
    }
    byFile.set(file, app);
    return app;
  };
}

function readApp(version: Version): App {
  const dir = version.dir;
  const prefix = dir === "." ? "" : `${dir}/`;
  const app: App = { dir, version, appDirectory: appDirectoryOf(prefix), routes: [], skipped: [] };
  if (!app.appDirectory) return app;
  const rootFile = firstExisting(withExts(`${app.appDirectory}/root`))!;
  app.routes.push(moduleRoute({ id: "root", file: rootFile, path: "", fullPath: "/", index: false, parentId: null, source: "root" }));
  readFlat(app, app.appDirectory, "routes", "root", "/");
  return app;
}

function firstExisting(candidates: string[]): string | null {
  return candidates.find((c) => files.exists(c)) ?? null;
}

const EXTS = ["tsx", "ts", "jsx", "js", "mts", "mjs"];
const withExts = (base: string) => EXTS.map((e) => `${base}.${e}`);

/** The app directory, when it holds a root route. */
function appDirectoryOf(prefix: string): string | null {
  const config = firstExisting([...withExts(`${prefix}vite.config`), `${prefix}remix.config.js`, `${prefix}remix.config.mjs`]);
  let appDir = "app";
  if (config) {
    const declared = rootOf(config).find({ rule: { kind: "pair", has: { field: "key", regex: "^[\"']?appDirectory[\"']?$" } } });
    const value = stringValue(declared?.field("value"));
    if (value) appDir = value.replace(/^\.\//, "").replace(/\/$/, "");
  }
  const dir = `${prefix}${appDir}`;
  return firstExisting(withExts(`${dir}/root`)) ? dir : null;
}

/** Where a file route's module sits: the routes directory, its flat name, and whether it is a folder route. */
export interface FlatInfo {
  base: string;
  flat: FlatName;
  /** `users.$id/route.tsx`: the folder holding the module, relative to the target; null for a plain file. */
  folder: string | null;
}

const flatInfo = Symbol("flatInfo");
type FileRoute = Route & { [flatInfo]?: FlatInfo };

export function flatInfoOf(route: Route): FlatInfo | null {
  return (route as FileRoute)[flatInfo] ?? null;
}

function readFlat(app: App, appDir: string, rootDirectory: string, parentId: string | null, parentPath: string) {
  const base = `${appDir}/${rootDirectory}`;
  if (!files.exists(base)) return;
  const entries: { flat: FlatName; file: string }[] = [];
  for (const file of files.list(`${base}/**/*`)) {
    const flat = flatName(file.slice(base.length + 1), rootDirectory);
    if (flat) entries.push({ flat, file });
  }
  const flats = entries.map((e) => e.flat);
  // Parents before children, so a child's parent path is known.
  entries.sort((a, b) => a.flat.raw.length - b.flat.raw.length || a.flat.name.localeCompare(b.flat.name));
  const full = new Map<string, string>();
  for (const { flat, file } of entries) {
    const parent = flatParent(flat, flats);
    const fullPath = flatPath(flat);
    full.set(flat.id, fullPath);
    const parentFull = parent ? full.get(parent.id) ?? parentPath : parentPath;
    const rel = relativeTo(parentFull, fullPath);
    const pathless = flat.raw[flat.raw.length - 1]?.startsWith("_") && !flat.index;
    const route = moduleRoute({
      id: flat.id,
      file,
      path: flat.index || pathless ? null : rel,
      fullPath,
      index: flat.index,
      parentId: parent ? parent.id : parentId,
      source: "fs",
    });
    const relFile = file.slice(base.length + 1);
    Object.defineProperty(route, flatInfo, { value: { base, flat, folder: relFile.includes("/") ? `${base}/${relFile.split("/")[0]}` : null } });
    app.routes.push(route);
  }
}

function relativeTo(parent: string, full: string): string {
  const p = parent.replace(/\/$/, "");
  return full.startsWith(p + "/") ? full.slice(p.length + 1) : full.replace(/^\//, "");
}

interface Declared {
  id: string;
  file: string;
  path: string | null;
  fullPath: string;
  index: boolean;
  parentId: string | null;
  source: Route["source"];
}

function moduleRoute(d: Declared): Route {
  const moduleNode = rootOf(d.file);
  const exported = (name: string) => (moduleNode ? exportOf(moduleNode, name) : null);
  return {
    node: moduleNode,
    id: d.id,
    path: d.path,
    fullPath: d.fullPath,
    index: d.index,
    layout: !d.index && (d.path === null || d.path === ""),
    source: d.source,
    file: d.file,
    parentId: d.parentId,
    params: patternParams(d.fullPath),
    moduleNode,
    loaderNode: asFunction(exported("loader")),
    actionNode: asFunction(exported("action")),
    clientLoaderNode: asFunction(exported("clientLoader")),
    clientActionNode: asFunction(exported("clientAction")),
    componentNode: asFunction(exported("default")) ?? exported("default"),
    errorBoundaryNode: asFunction(exported("ErrorBoundary")),
  };
}

/** The route `node` belongs to: the declaration it is inside, else the route whose module, loader, action or component holds it. */
export function routeOfIn(app: App, node: SgNode): Route | null {
  const file = fileOf(node);
  const at = node.range();
  const inside = (outer: SgNode | null) => {
    if (!outer || fileOf(outer) !== file) return false;
    const r = outer.range();
    return at.start.index >= r.start.index && at.end.index <= r.end.index;
  };
  let best: Route | null = null;
  let bestSize = Infinity;
  for (const route of app.routes) {
    for (const candidate of [route.loaderNode, route.actionNode, route.clientLoaderNode, route.clientActionNode, route.componentNode]) {
      if (!inside(candidate)) continue;
      const size = candidate!.range().end.index - candidate!.range().start.index;
      if (size < bestSize) {
        best = route;
        bestSize = size;
      }
    }
  }
  if (best) return best;
  return app.routes.find((r) => r.file === file) ?? null;
}
