// The route tree of an app, from every place React Router reads routes:
// framework mode's routes.ts, flat file routes (React Router 7 `flatRoutes()`
// and Remix 2's app/routes), data routers' route objects, and <Route> elements.

import { symbols, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { apiOf, calleeApi, isApi } from "./apis.ts";
import {
  asFunction,
  attributeValue,
  exportOf,
  fileOf,
  jsxAttribute,
  jsxChildren,
  property,
  rootOf,
  stringValue,
  unwrap,
  where,
} from "./ast.ts";
import { flatName, flatParent, flatPath, joinPaths, patternParams, type FlatName } from "./paths.ts";
import { detectVersion, type Version, type VersionOption } from "./version.ts";

/** One route, wherever it is declared. */
export interface Route {
  /**
   * The declaration: the `route()`/`index()`/`layout()` call (routes.ts), the
   * route object, the `<Route>` element, or the module's root node for a
   * file route and the root route.
   */
  node: SgNode;
  /** React Router's route id: `routes/users.$id`, `root`, an object's `id`, else `<file>:<position>`. */
  id: string;
  /** The path as declared, relative to the parent; null for index and pathless routes. */
  path: string | null;
  /** The full URL pattern: `/users/:id`. */
  fullPath: string;
  index: boolean;
  /** A pathless layout route (no path, not index), including the root route. */
  layout: boolean;
  /** `config` (routes.ts), `fs` (file route), `root`, `object` (data router), or `jsx` (`<Route>`). */
  source: "config" | "fs" | "root" | "object" | "jsx";
  /** Its module, relative to the target, when it has one (framework and file routes, `lazy` imports). */
  file: string | null;
  parentId: string | null;
  /** Params of `fullPath`, ancestors' included: `["id"]`; `"*"` for a splat. */
  params: string[];
  /** The string literal holding `path` (routes.ts, objects, `<Route>`); null for file routes. */
  pathNode: SgNode | null;
  /** The route module's root node. */
  moduleNode: SgNode | null;
  loaderNode: SgNode | null;
  actionNode: SgNode | null;
  clientLoaderNode: SgNode | null;
  clientActionNode: SgNode | null;
  /** The route's component: the module's default export, `Component`, or the component `element` renders. */
  componentNode: SgNode | null;
  errorBoundaryNode: SgNode | null;
}

/** A route declaration the model saw and could not read, so the tree may be missing routes under it. */
export interface Skipped {
  node: SgNode;
  reason: string;
}

/** One app: a package that uses React Router, its version and its routes. */
export interface App {
  /** The package directory, relative to the target. */
  dir: string;
  version: Version;
  /** Framework and Remix apps: `app` by default. Null for library (data or declarative) apps. */
  appDirectory: string | null;
  routes: Route[];
  skipped: Skipped[];
}

const apps = new Map<string, App>();

/** The app `file` belongs to, with its route tree, read once per step and worker. */
export function appOf(file: string, forced?: VersionOption): App {
  const version = detectVersion(file, forced);
  const key = `${version.dir}|${forced ?? ""}`;
  let app = apps.get(key);
  if (!app) {
    app = readApp(version);
    apps.set(key, app);
  }
  return app;
}

function readApp(version: Version): App {
  const dir = version.dir;
  const prefix = dir === "." ? "" : `${dir}/`;
  const app: App = { dir, version, appDirectory: null, routes: [], skipped: [] };
  const appDirectory = frameworkAppDirectory(prefix, version);
  if (appDirectory) {
    app.appDirectory = appDirectory;
    readFramework(app, appDirectory);
  }
  readLibraryRoutes(app, prefix, appDirectory);
  return app;
}

function firstExisting(candidates: string[]): string | null {
  return candidates.find((c) => files.exists(c)) ?? null;
}

const EXTS = ["tsx", "ts", "jsx", "js", "mts", "mjs"];
const withExts = (base: string) => EXTS.map((e) => `${base}.${e}`);

/** The app directory of a framework (React Router 7) or Remix 2 app, or null for a library app. */
function frameworkAppDirectory(prefix: string, version: Version): string | null {
  const config = firstExisting([...withExts(`${prefix}react-router.config`), ...withExts(`${prefix}vite.config`), `${prefix}remix.config.js`, `${prefix}remix.config.mjs`]);
  let appDir = "app";
  if (config) {
    const declared = rootOf(config).find({ rule: { kind: "pair", has: { field: "key", regex: "^[\"']?appDirectory[\"']?$" } } });
    const value = stringValue(declared?.field("value"));
    if (value) appDir = value.replace(/^\.\//, "").replace(/\/$/, "");
  }
  const dir = `${prefix}${appDir}`;
  const hasRoot = firstExisting(withExts(`${dir}/root`));
  const hasConfig = firstExisting(withExts(`${dir}/routes`));
  if (version.version === 7 && hasConfig) return dir;
  if (version.version === "remix-2" && hasRoot) return dir;
  if (version.version === 7 && hasRoot && files.exists(`${dir}/routes`)) return dir;
  return null;
}

function readFramework(app: App, appDir: string) {
  const rootFile = firstExisting(withExts(`${appDir}/root`));
  let parentId: string | null = null;
  if (rootFile) {
    app.routes.push(moduleRoute(app, { id: "root", file: rootFile, path: "", fullPath: "/", index: false, parentId: null, source: "root", node: null, pathNode: null }));
    parentId = "root";
  }
  const configFile = app.version.version === 7 ? firstExisting(withExts(`${appDir}/routes`)) : null;
  if (configFile) {
    const root = rootOf(configFile);
    const exported = unwrap(exportOf(root, "default"));
    if (exported?.kind() === "call_expression" && calleeApi(exported)?.name === "flatRoutes") {
      readFlat(app, appDir, flatRoutesDirectory(exported), parentId, "/");
      return;
    }
    if (!exported || exported.kind() !== "array") {
      app.skipped.push({ node: exported ?? root, reason: `${configFile}'s default export is not an array of routes` });
      return;
    }
    readConfigArray(app, appDir, exported, parentId, "/", "");
  } else readFlat(app, appDir, "routes", parentId, "/");
}

function readConfigArray(app: App, appDir: string, array: SgNode, parentId: string | null, parentPath: string, pathPrefix: string) {
  for (const element of array.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
    if (element.kind() === "spread_element") {
      readConfigSpread(app, appDir, element, parentId, parentPath, pathPrefix);
      continue;
    }
    const call = unwrap(element);
    const api = call?.kind() === "call_expression" ? calleeApi(call) : null;
    if (!call || !api || !["route", "index", "layout"].includes(api.name)) {
      app.skipped.push({ node: element, reason: `${where(element)}: not a route(), index() or layout() call` });
      continue;
    }
    const args = call.field("arguments")!.children().filter((c) => c.isNamed() && c.kind() !== "comment");
    let pathNode: SgNode | null = null;
    let fileNode: SgNode | null;
    let rest: SgNode[];
    if (api.name === "route") {
      pathNode = args[0] ?? null;
      fileNode = args[1] ?? null;
      rest = args.slice(2);
    } else {
      fileNode = args[0] ?? null;
      rest = args.slice(1);
    }
    const options = rest.find((a) => unwrap(a)?.kind() === "object") ?? null;
    const children = rest.find((a) => unwrap(a)?.kind() === "array") ?? null;
    const declaredPath = api.name === "route" ? stringValue(pathNode) : null;
    const relFile = stringValue(fileNode);
    if ((api.name === "route" && declaredPath === null) || relFile === null) {
      app.skipped.push({ node: call, reason: `${where(call)}: path and file must be string literals` });
      continue;
    }
    const path = declaredPath === null ? null : pathPrefix ? joinRelative(pathPrefix, declaredPath) : declaredPath;
    const file = `${appDir}/${relFile.replace(/^\.\//, "")}`;
    const explicitId = options ? stringValue(property(unwrap(options)!, "id")) : null;
    const id = explicitId ?? relFile.replace(/^\.\//, "").replace(/\.[^./]+$/, "");
    const fullPath = path === null ? parentPath : joinPaths(parentPath, path);
    const route = moduleRoute(app, { id, file, path, fullPath, index: api.name === "index", parentId, source: "config", node: call, pathNode: api.name === "route" ? pathNode : null });
    app.routes.push(route);
    if (children) readConfigArray(app, appDir, unwrap(children)!, id, fullPath, "");
  }
}

function joinRelative(prefix: string, path: string): string {
  return [prefix.replace(/\/$/, ""), path.replace(/^\//, "")].filter(Boolean).join("/");
}

function readConfigSpread(app: App, appDir: string, spread: SgNode, parentId: string | null, parentPath: string, pathPrefix: string) {
  const call = unwrap(spread.children().find((c) => c.isNamed()) ?? null);
  const api = call?.kind() === "call_expression" ? calleeApi(call) : null;
  if (call && api?.name === "prefix") {
    const [prefixNode, children] = call.field("arguments")!.children().filter((c) => c.isNamed());
    const value = stringValue(prefixNode);
    if (value === null || unwrap(children)?.kind() !== "array") {
      app.skipped.push({ node: call, reason: `${where(call)}: prefix() needs a string and an array` });
      return;
    }
    readConfigArray(app, appDir, unwrap(children)!, parentId, parentPath, joinRelative(pathPrefix, value));
    return;
  }
  if (call && api?.name === "flatRoutes") {
    readFlat(app, appDir, flatRoutesDirectory(call), parentId, parentPath);
    return;
  }
  app.skipped.push({ node: spread, reason: `${where(spread)}: routes from ${call?.text().slice(0, 40) ?? "this spread"} are not read` });
}

/** Where a file route's module sits: the routes directory, its flat name, and whether it is a folder route. */
export interface FlatInfo {
  base: string;
  flat: FlatName;
  /** `users.$id/route.tsx`: the folder holding the module, relative to the target; null for a plain file. */
  folder: string | null;
}

const flatInfos = new WeakMap<Route, FlatInfo>();

export function flatInfoOf(route: Route): FlatInfo | null {
  return flatInfos.get(route) ?? null;
}

/** `flatRoutes({ rootDirectory: "pages" })`'s directory, relative to the app directory. */
function flatRoutesDirectory(call: SgNode): string {
  const options = unwrap(call.field("arguments")!.children().find((c) => c.isNamed()) ?? null);
  const rootDirectory = options?.kind() === "object" ? stringValue(property(options, "rootDirectory")) : null;
  return rootDirectory?.replace(/^\.\//, "") ?? "routes";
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
    const route = moduleRoute(app, {
        id: flat.id,
        file,
        path: flat.index || pathless ? null : rel,
        fullPath,
        index: flat.index,
        parentId: parent ? parent.id : parentId,
        source: "fs",
        node: null,
        pathNode: null,
      });
    const relFile = file.slice(base.length + 1);
    flatInfos.set(route, { base, flat, folder: relFile.includes("/") ? `${base}/${relFile.split("/")[0]}` : null });
    app.routes.push(route);
  }
}

function relativeTo(parent: string, full: string): string {
  const p = parent.replace(/\/$/, "");
  return full.startsWith(p + "/") ? full.slice(p.length + 1) : full.replace(/^\//, "");
}

interface Declared {
  id: string;
  file: string | null;
  path: string | null;
  fullPath: string;
  index: boolean;
  parentId: string | null;
  source: Route["source"];
  node: SgNode | null;
  pathNode: SgNode | null;
}

function moduleRoute(_app: App, d: Declared): Route {
  const moduleNode = d.file && files.exists(d.file) ? rootOf(d.file) : null;
  const exported = (name: string) => (moduleNode ? exportOf(moduleNode, name) : null);
  return {
    node: d.node ?? moduleNode!,
    id: d.id,
    path: d.path,
    fullPath: d.fullPath,
    index: d.index,
    layout: !d.index && (d.path === null || d.path === ""),
    source: d.source,
    file: d.file,
    parentId: d.parentId,
    params: patternParams(d.fullPath),
    pathNode: d.pathNode,
    moduleNode,
    loaderNode: asFunction(exported("loader")),
    actionNode: asFunction(exported("action")),
    clientLoaderNode: asFunction(exported("clientLoader")),
    clientActionNode: asFunction(exported("clientAction")),
    componentNode: asFunction(exported("default")) ?? exported("default"),
    errorBoundaryNode: asFunction(exported("ErrorBoundary")),
  };
}

// ── Data routers and <Route> elements ─────────────────────────────────────

const CREATORS = ["createBrowserRouter", "createHashRouter", "createMemoryRouter", "createStaticRouter", "createStaticHandler", "useRoutes"];
const ELEMENT_CREATORS = ["createRoutesFromElements", "createRoutesFromChildren"];
const MAYBE_ROUTER = /create(Browser|Hash|Memory|Static)(Router|Handler)|useRoutes|createRoutesFrom(Elements|Children)|<Routes\b/;

function readLibraryRoutes(app: App, prefix: string, appDirectory: string | null) {
  for (const file of files.list(`${prefix}**/*.{tsx,ts,jsx,js}`)) {
    if (file.includes("node_modules/")) continue;
    if (appDirectory && file.startsWith(appDirectory + "/")) continue;
    if (prefix === "" ? false : !file.startsWith(prefix)) continue;
    if (!MAYBE_ROUTER.test(files.read(file))) continue;
    const root = rootOf(file);
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const api = calleeApi(call);
      if (!api) continue;
      const first = call.field("arguments")?.children().find((c) => c.isNamed()) ?? null;
      if (CREATORS.includes(api.name)) {
        const array = arrayOf(first);
        if (!array) {
          app.skipped.push({ node: call, reason: `${where(call)}: ${api.name}'s routes are not an array literal the model can follow` });
          continue;
        }
        readObjects(app, array, null, "/", `${fileOf(array)}:`);
      } else if (ELEMENT_CREATORS.includes(api.name)) {
        const element = unwrap(first);
        if (!element || !/^jsx_/.test(String(element.kind()))) continue;
        const elements = element.kind() === "jsx_element" && isFragment(element) ? jsxChildren(element) : [element];
        readElements(app, elements, null, "/", `${fileOf(element)}:`);
      }
    }
    for (const routes of root.findAll({ rule: { kind: "jsx_element" } })) {
      if (!isApi(routes.field("open_tag")?.field("name") ?? null, "Routes")) continue;
      // <Routes> nested inside another route's element are descendant routes; they read as top level here.
      readElements(app, jsxChildren(routes), null, "/", `${fileOf(routes)}:${routes.range().start.line + 1}:`);
    }
  }
}

function isFragment(element: SgNode): boolean {
  return !element.field("open_tag")?.field("name");
}

/** The array literal an expression is, or the one a variable (in any file) is initialized with. */
function arrayOf(node: SgNode | null): SgNode | null {
  const value = unwrap(node);
  if (!value) return null;
  if (value.kind() === "array") return value;
  if (value.kind() === "identifier") {
    const def = symbols("tsx").definition.get(value)?.[0]?.node;
    if (!def) return null;
    const declarator = def.kind() === "variable_declarator" ? def : def.ancestors().find((a) => a.kind() === "variable_declarator");
    const init = unwrap(declarator?.field("value") ?? null);
    return init?.kind() === "array" ? init : null;
  }
  return null;
}

function readObjects(app: App, array: SgNode, parentId: string | null, parentPath: string, idPrefix: string) {
  const elements = array.children().filter((c) => c.isNamed() && c.kind() !== "comment");
  elements.forEach((element, i) => {
    const object = unwrap(element);
    if (!object || object.kind() !== "object") {
      app.skipped.push({ node: element, reason: `${where(element)}: not a route object literal` });
      return;
    }
    const pathNode = property(object, "path");
    const path = stringValue(pathNode);
    if (pathNode && path === null) {
      app.skipped.push({ node: object, reason: `${where(object)}: path is not a string literal` });
      return;
    }
    const index = property(object, "index")?.text() === "true";
    const position = parentId && parentId.startsWith(idPrefix) ? `${parentId.slice(idPrefix.length)}-${i}` : `${i}`;
    const id = stringValue(property(object, "id")) ?? `${idPrefix}${position}`;
    const fullPath = path === null ? parentPath : joinPaths(parentPath, path);
    const lazy = lazyModule(property(object, "lazy"));
    const lazyRoot = lazy && files.exists(lazy) ? rootOf(lazy) : null;
    const fromLazy = (name: string) => (lazyRoot ? exportOf(lazyRoot, name) : null);
    const route: Route = {
      node: object,
      id,
      path,
      fullPath,
      index,
      layout: !index && !path,
      source: "object",
      file: lazy,
      parentId,
      params: patternParams(fullPath),
      pathNode,
      moduleNode: lazyRoot,
      loaderNode: functionOf(property(object, "loader")) ?? asFunction(fromLazy("loader")),
      actionNode: functionOf(property(object, "action")) ?? asFunction(fromLazy("action")),
      clientLoaderNode: null,
      clientActionNode: null,
      componentNode: componentOf(property(object, "Component") ?? property(object, "element")) ?? componentOf(fromLazy("Component") ?? fromLazy("default")),
      errorBoundaryNode: componentOf(property(object, "ErrorBoundary") ?? property(object, "errorElement")),
    };
    app.routes.push(route);
    const children = arrayOf(property(object, "children"));
    if (children) readObjects(app, children, id, fullPath, idPrefix);
  });
}

function readElements(app: App, elements: SgNode[], parentId: string | null, parentPath: string, idPrefix: string) {
  elements.forEach((element, i) => {
    const tag = element.kind() === "jsx_self_closing_element" ? element : element.field("open_tag");
    if (!isApi(tag?.field("name") ?? null, "Route")) return;
    const pathNode = attributeValue(jsxAttribute(element, "path"));
    const path = stringValue(pathNode);
    if (pathNode && path === null) {
      app.skipped.push({ node: element, reason: `${where(element)}: path is not a string literal` });
      return;
    }
    const indexAttr = jsxAttribute(element, "index");
    const index = !!indexAttr && (attributeValue(indexAttr) === null || attributeValue(indexAttr)!.text() === "true");
    const position = parentId && parentId.startsWith(idPrefix) ? `${parentId.slice(idPrefix.length)}-${i}` : `${i}`;
    const id = stringValue(attributeValue(jsxAttribute(element, "id"))) ?? `${idPrefix}${position}`;
    const fullPath = path === null ? parentPath : joinPaths(parentPath, path);
    const lazy = lazyModule(attributeValue(jsxAttribute(element, "lazy")));
    const lazyRoot = lazy && files.exists(lazy) ? rootOf(lazy) : null;
    const fromLazy = (name: string) => (lazyRoot ? exportOf(lazyRoot, name) : null);
    const attr = (name: string) => attributeValue(jsxAttribute(element, name));
    app.routes.push({
      node: element,
      id,
      path,
      fullPath,
      index,
      layout: !index && !path,
      source: "jsx",
      file: lazy,
      parentId,
      params: patternParams(fullPath),
      pathNode,
      moduleNode: lazyRoot,
      loaderNode: functionOf(attr("loader")) ?? asFunction(fromLazy("loader")),
      actionNode: functionOf(attr("action")) ?? asFunction(fromLazy("action")),
      clientLoaderNode: null,
      clientActionNode: null,
      componentNode: componentOf(attr("Component") ?? attr("element")) ?? componentOf(fromLazy("Component") ?? fromLazy("default")),
      errorBoundaryNode: componentOf(attr("ErrorBoundary") ?? attr("errorElement")),
    });
    readElements(app, jsxChildren(element), id, fullPath, idPrefix);
  });
}

/** `() => import("./routes/user")`: the module, relative to the target. */
function lazyModule(node: SgNode | null): string | null {
  const fn = asFunction(node);
  if (!fn) return null;
  const call = fn.find({ rule: { kind: "call_expression", has: { field: "function", kind: "import" } } });
  const specifier = stringValue(call?.field("arguments")?.children().find((c) => c.isNamed()) ?? null);
  if (!specifier) return null;
  const resolved = symbols("tsx").resolveModule(fn, specifier);
  return resolved ? toTargetPath(resolved, fn) : null;
}

/** A path `resolveModule` answers (absolute) as the target's own relative path. */
function toTargetPath(absolute: string, from: SgNode): string {
  const root = from.getRoot();
  const full = root.filename().replace(/\\/g, "/");
  const base = full.slice(0, full.length - root.relativeFilename().replace(/\\/g, "/").length);
  const path = absolute.replace(/\\/g, "/");
  return path.startsWith(base) ? path.slice(base.length) : path;
}

/** A function-valued property: inline, or a variable or import that names a function. */
export function functionOf(node: SgNode | null): SgNode | null {
  const direct = asFunction(node);
  if (direct) return direct;
  const value = unwrap(node);
  if (value?.kind() === "identifier" || value?.kind() === "shorthand_property_identifier") {
    const def = symbols("tsx").definition.get(value)?.[0]?.node;
    if (!def) return null;
    const holder = def.kind() === "identifier" ? def.parent() : def;
    return asFunction(holder) ?? asFunction(holder?.kind() === "function_declaration" ? holder : null);
  }
  return null;
}

/** The component a `Component` value or an `element={<User />}` renders. */
function componentOf(node: SgNode | null): SgNode | null {
  const value = unwrap(node);
  if (!value) return null;
  if (value.kind() === "jsx_self_closing_element" || value.kind() === "jsx_element") {
    const name = (value.kind() === "jsx_element" ? value.field("open_tag") : value)?.field("name") ?? null;
    if (!name || apiOf(name)) return null;
    return functionOf(name);
  }
  return functionOf(value);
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
    for (const candidate of [route.source === "fs" || route.source === "root" ? null : route.node, route.loaderNode, route.actionNode, route.clientLoaderNode, route.clientActionNode, route.componentNode]) {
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
