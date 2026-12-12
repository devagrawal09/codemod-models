// The route tree of an app, from every place React Router 6 reads routes:
// data routers' route objects and <Route> elements.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { files } from "codemod/files";
import { apiOf, calleeApi, isApi } from "./apis.ts";
import { asFunction, attributeValue, exportOf, fileOf, jsxAttribute, jsxChildren, property, rootOf, stringValue, unwrap, where } from "./ast.ts";
import { joinPaths, patternParams } from "./paths.ts";
import { detectVersion, type Version } from "./version.ts";

/** One route, wherever it is declared. */
export interface Route {
  /** The declaration: the route object or the `<Route>` element. */
  node: SgNode;
  /** React Router's route id: an object's or element's `id`, else `<file>:<position>`. */
  id: string;
  /** The path as declared, relative to the parent; null for index and pathless routes. */
  path: string | null;
  /** The full URL pattern: `/users/:id`. */
  fullPath: string;
  index: boolean;
  /** A pathless layout route (no path, not index). */
  layout: boolean;
  /** `object` (data router) or `jsx` (`<Route>`). */
  source: "object" | "jsx";
  /** Its `lazy` module, relative to the target, when it has one. */
  file: string | null;
  parentId: string | null;
  /** Params of `fullPath`, ancestors' included: `["id"]`; `"*"` for a splat. */
  params: string[];
  /** The string literal holding `path`. */
  pathNode: SgNode | null;
  /** The `lazy` module's root node. */
  moduleNode: SgNode | null;
  loaderNode: SgNode | null;
  actionNode: SgNode | null;
  /** The route's component: `Component`, the component `element` renders, or the `lazy` module's. */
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
  const prefix = version.dir === "." ? "" : `${version.dir}/`;
  const app: App = { dir: version.dir, version, routes: [], skipped: [] };
  readLibraryRoutes(app, prefix);
  return app;
}

const CREATORS = ["createBrowserRouter", "createHashRouter", "createMemoryRouter", "createStaticRouter", "createStaticHandler", "useRoutes"];
const ELEMENT_CREATORS = ["createRoutesFromElements", "createRoutesFromChildren"];
const MAYBE_ROUTER = /create(Browser|Hash|Memory|Static)(Router|Handler)|useRoutes|createRoutesFrom(Elements|Children)|<Routes\b/;

function readLibraryRoutes(app: App, prefix: string) {
  for (const file of files.list(`${prefix}**/*.{tsx,ts,jsx,js}`)) {
    if (file.includes("node_modules/")) continue;
    if (prefix === "" ? false : !file.startsWith(prefix)) continue;
    const text = files.read(file);
    if (!MAYBE_ROUTER.test(text)) continue;
    const root = rootOf(file, text);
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
    for (const candidate of [route.node, route.loaderNode, route.actionNode, route.componentNode]) {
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
