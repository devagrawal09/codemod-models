// Routers (`new VueRouter({...})`), plugin installs (`Vue.use(VueRouter)`)
// and route records.

import type { SgNode } from "codemod/ast-grep";

import {
  apiOf,
  entriesOf,
  entryOf,
  fileOf,
  findAllKinds,
  functionOf,
  hasSpread,
  keyName,
  lineAt,
  localObject,
  namedChildren,
  stringValue,
  strip,
  valueOf,
} from "./bindings.ts";
import { isRouter } from "./api.ts";
import { scriptRoots } from "./sfc.ts";

/** The router options Vue Router 3 reads. */
export const ROUTER_OPTIONS = [
  "routes",
  "mode",
  "base",
  "fallback",
  "linkActiveClass",
  "linkExactActiveClass",
  "scrollBehavior",
  "parseQuery",
  "stringifyQuery",
] as const;

export interface Router {
  /** The `new VueRouter(...)` expression. */
  node: SgNode;
  file: string;
  line: number;
  /** The argument as written (an object, or an identifier bound to one), or null. */
  optionsNode: SgNode | null;
  /** The options object literal (through a `const` in the same file), or null. */
  objectNode: SgNode | null;
  /** The option keys written in the object, in order. */
  options: string[];
  /** Whether the options object spreads another in (its other keys are unknown). */
  hasSpread: boolean;
  /** `mode` as a string, when it is a literal: `history`, `hash`, `abstract`. Null when absent or computed. */
  mode: string | null;
  modeNode: SgNode | null;
  /** `base` as a string, when it is a literal. */
  base: string | null;
  baseNode: SgNode | null;
  routesNode: SgNode | null;
  fallbackNode: SgNode | null;
  linkActiveClassNode: SgNode | null;
  linkExactActiveClassNode: SgNode | null;
  scrollBehaviorNode: SgNode | null;
  parseQueryNode: SgNode | null;
  stringifyQueryNode: SgNode | null;
  /** The name the router is bound to (`const router = new VueRouter()`), or null. */
  bindingNode: SgNode | null;
  /** Whether the file exports the router (`export default router`, `export const router`). */
  exported: boolean;
}

/** Every `new VueRouter(...)` in `root`'s scripts. */
export function findRouters(root: SgNode): Router[] {
  const routers: Router[] = [];
  for (const script of scriptRoots(root)) {
    for (const node of script.findAll({ rule: { kind: "new_expression" } })) {
      if (apiOf(node.field("constructor")) !== "VueRouter") continue;
      routers.push(routerOf(node));
    }
  }
  return routers;
}

function routerOf(node: SgNode): Router {
  const optionsNode = namedChildren(node.field("arguments"))[0] ?? null;
  const stripped = strip(optionsNode);
  const objectNode = stripped?.is("object") ? stripped : localObject(stripped);
  const option = (key: string) => {
    const entry = entryOf(objectNode, key);
    return entry ? (entry.is("pair") ? entry.field("value") : entry) : null;
  };
  const modeNode = option("mode");
  const baseNode = option("base");
  const bindingNode = bindingOf(node);
  return {
    node,
    file: fileOf(node),
    line: lineAt(node),
    optionsNode,
    objectNode,
    options: entriesOf(objectNode).map((e) => keyName(e) ?? ""),
    hasSpread: hasSpread(objectNode),
    mode: stringValue(modeNode),
    modeNode,
    base: stringValue(baseNode),
    baseNode,
    routesNode: option("routes"),
    fallbackNode: option("fallback"),
    linkActiveClassNode: option("linkActiveClass"),
    linkExactActiveClassNode: option("linkExactActiveClass"),
    scrollBehaviorNode: option("scrollBehavior"),
    parseQueryNode: option("parseQuery"),
    stringifyQueryNode: option("stringifyQuery"),
    bindingNode,
    exported: isExported(node, bindingNode),
  };
}

function bindingOf(node: SgNode): SgNode | null {
  const parent = node.parent();
  if (parent?.is("variable_declarator") && parent.field("value")?.id() === node.id()) {
    const name = parent.field("name");
    return name?.is("identifier") ? name : null;
  }
  return null;
}

function isExported(node: SgNode, binding: SgNode | null): boolean {
  if (node.parent()?.is("export_statement")) return true;
  if (!binding) return false;
  if (node.ancestors().some((a) => a.is("export_statement"))) return true;
  const name = binding.text();
  return node
    .getRoot()
    .root()
    .findAll({ rule: { kind: "export_statement" } })
    .some((e) => {
      const value = e.field("value") ?? e.field("declaration");
      if (value?.is("identifier") && value.text() === name) return true;
      return !!e.find({ rule: { kind: "export_specifier", has: { field: "name", regex: `^${name}$` } } });
    });
}

/** Whether `node` is `new VueRouter(...)`. */
export function isRouterConstruction(node: SgNode): boolean {
  return node.is("new_expression") && apiOf(node.field("constructor")) === "VueRouter";
}

// ---------------------------------------------------------------- installs

export interface Install {
  /** The `Vue.use(VueRouter)` call. */
  node: SgNode;
  /** The statement the call is, when it is one on its own; null inside a larger expression. */
  statementNode: SgNode | null;
  /** What `.use` is called on (`Vue`, `localVue`). */
  receiverNode: SgNode;
  /** The plugin argument (bound to the router class). */
  pluginNode: SgNode;
  file: string;
  line: number;
}

/** Every `X.use(VueRouter)` in `root`'s scripts: the router class installed as a plugin. */
export function findInstalls(root: SgNode): Install[] {
  const installs: Install[] = [];
  for (const script of scriptRoots(root)) {
    for (const node of script.findAll({ rule: { kind: "call_expression" } })) {
      const callee = strip(node.field("function"));
      if (!callee?.is("member_expression") || callee.field("property")?.text() !== "use") continue;
      const plugin = namedChildren(node.field("arguments"))[0];
      if (!plugin || apiOf(plugin) !== "VueRouter") continue;
      const parent = node.parent();
      installs.push({
        node,
        statementNode: parent?.is("expression_statement") ? parent : null,
        receiverNode: callee.field("object")!,
        pluginNode: plugin,
        file: fileOf(node),
        line: lineAt(node),
      });
    }
  }
  return installs;
}

// ---------------------------------------------------------------- route records

/** Where a route record was found. */
export type RouteSource = "router" | "children" | "addRoute" | "addRoutes" | "typed" | "export";

export interface RouteRecord {
  /** The record's object literal. */
  node: SgNode;
  file: string;
  line: number;
  source: RouteSource;
  /** The parent record's object, for a child. */
  parentNode: SgNode | null;
  /** `path` as a string, when it is a literal. */
  path: string | null;
  pathNode: SgNode | null;
  name: string | null;
  nameNode: SgNode | null;
  componentNode: SgNode | null;
  /** The module a lazy component imports (`() => import("./Home.vue")`), or null. */
  lazyImport: string | null;
  componentsNode: SgNode | null;
  childrenNode: SgNode | null;
  /** `redirect` as a string, when it is a literal. */
  redirect: string | null;
  redirectNode: SgNode | null;
  aliasNode: SgNode | null;
  metaNode: SgNode | null;
  propsNode: SgNode | null;
  beforeEnterNode: SgNode | null;
  caseSensitiveNode: SgNode | null;
  pathToRegexpOptionsNode: SgNode | null;
  /** Whether the path has a `*` (a catch-all, or a wildcard segment). */
  isCatchAll: boolean;
  /** Unnamed regexp groups in the path (`/foo/(.*)`), in order. */
  unnamedParams: number;
  /** The record's keys, in order. */
  keys: string[];
}

/** Every route record in `root`'s scripts: router routes, children, addRoute(s), typed and exported route arrays. */
export function findRouteRecords(root: SgNode): RouteRecord[] {
  const records = new Map<number, RouteRecord>();
  const visitArray = (array: SgNode | null, source: RouteSource, parent: SgNode | null) => {
    const list = strip(array);
    const items = list?.is("array") ? list : localObject(list, "array");
    for (const item of namedChildren(items)) {
      if (item.is("spread_element")) {
        visitArray(namedChildren(item)[0] ?? null, source, parent);
        continue;
      }
      visitRecord(item, source, parent);
    }
  };
  const visitRecord = (value: SgNode | null, source: RouteSource, parent: SgNode | null) => {
    const stripped = strip(value);
    const object = stripped?.is("object") ? stripped : localObject(stripped);
    if (!object || records.has(object.id())) return;
    const record = recordOf(object, source, parent);
    records.set(object.id(), record);
    if (record.childrenNode) visitArray(record.childrenNode, "children", object);
  };

  for (const router of findRouters(root)) visitArray(router.routesNode, "router", null);
  for (const script of scriptRoots(root)) {
    for (const call of script.findAll({ rule: { kind: "call_expression" } })) {
      const callee = strip(call.field("function"));
      if (!callee?.is("member_expression") || !isRouter(callee.field("object"))) continue;
      const method = callee.field("property")?.text();
      const args = namedChildren(call.field("arguments"));
      if (method === "addRoutes" && args.length === 1) visitArray(args[0], "addRoutes", null);
      if (method === "addRoute" && args.length >= 1 && args.length <= 2) visitRecord(args[args.length - 1], "addRoute", null);
    }
    // const routes: RouteConfig[] = [...]; const home: RouteConfig = {...}; [...] as RouteConfig[]
    for (const declarator of script.findAll({ rule: { kind: "variable_declarator" } })) {
      const annotation = declarator.field("type");
      if (!annotation || !isRouteConfigType(annotation)) continue;
      const value = strip(declarator.field("value"));
      if (value?.is("array")) visitArray(value, "typed", null);
      else if (value?.is("object")) visitRecord(value, "typed", null);
    }
    for (const cast of findAllKinds(script, ["as_expression", "satisfies_expression"])) {
      const [value, type] = namedChildren(cast);
      if (!type || !isRouteConfigType(type)) continue;
      if (value?.is("array")) visitArray(value, "typed", null);
      else if (value?.is("object")) visitRecord(value, "typed", null);
    }
    // export default [...]; export const routes = [...]: route-shaped arrays a router imports
    for (const array of exportedArrays(script)) {
      const items = namedChildren(array).filter((i) => !i.is("spread_element"));
      if (items.length && items.every((i) => isRouteShaped(strip(i)))) visitArray(array, "export", null);
    }
  }
  return [...records.values()].sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Whether a type annotation names `RouteConfig` (`RouteConfig[]`, `Array<RouteConfig>`). */
function isRouteConfigType(node: SgNode): boolean {
  const names = [node, ...findAllKinds(node, ["type_identifier", "nested_type_identifier"])];
  return names.some((n) => (n.is("type_identifier") || n.is("nested_type_identifier")) && apiOf(n) === "RouteConfig");
}

function exportedArrays(script: SgNode): SgNode[] {
  const arrays: SgNode[] = [];
  for (const statement of script.findAll({ rule: { kind: "export_statement" } })) {
    const value = strip(statement.field("value"));
    if (value?.is("array")) arrays.push(value);
    else if (value?.is("identifier")) {
      const local = localObject(value, "array");
      if (local) arrays.push(local);
    }
    for (const declarator of statement.findAll({ rule: { kind: "variable_declarator" } })) {
      const v = strip(declarator.field("value"));
      if (v?.is("array")) arrays.push(v);
    }
  }
  return arrays;
}

/** Whether an object looks like a route record: a string `path` and a component, components, redirect or children. */
export function isRouteShaped(object: SgNode | null): boolean {
  if (!object?.is("object")) return false;
  const keys = entriesOf(object).map((e) => keyName(e));
  return keys.includes("path") && keys.some((k) => k === "component" || k === "components" || k === "redirect" || k === "children");
}

function recordOf(object: SgNode, source: RouteSource, parent: SgNode | null): RouteRecord {
  const value = (key: string) => valueOf(entryOf(object, key));
  const pathNode = value("path");
  const path = stringValue(pathNode);
  const componentNode = value("component");
  return {
    node: object,
    file: fileOf(object),
    line: lineAt(object),
    source,
    parentNode: parent,
    path,
    pathNode,
    name: stringValue(value("name")),
    nameNode: value("name"),
    componentNode,
    lazyImport: lazyImportOf(componentNode),
    componentsNode: value("components"),
    childrenNode: value("children"),
    redirect: stringValue(value("redirect")),
    redirectNode: value("redirect"),
    aliasNode: value("alias"),
    metaNode: value("meta"),
    propsNode: value("props"),
    beforeEnterNode: value("beforeEnter"),
    caseSensitiveNode: value("caseSensitive"),
    pathToRegexpOptionsNode: value("pathToRegexpOptions"),
    isCatchAll: path !== null && path.includes("*"),
    unnamedParams: path === null ? 0 : unnamedGroups(path).length,
    keys: entriesOf(object).map((e) => keyName(e) ?? ""),
  };
}

/** The start index of each unnamed regexp group (`(` not right after a `:param`) in a path. */
export function unnamedGroups(path: string): number[] {
  const starts: number[] = [];
  let depth = 0;
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "(") {
      if (depth === 0 && !/:[A-Za-z_$][\w$]*$/.test(path.slice(0, i))) starts.push(i);
      depth++;
    } else if (c === ")") depth--;
  }
  return starts;
}

/** `() => import("./Home.vue")` (or a function returning one) gives `./Home.vue`. */
export function lazyImportOf(component: SgNode | null): string | null {
  const fn = functionOf(component);
  if (!fn) return null;
  const call = fn.find({ rule: { kind: "call_expression", has: { field: "function", kind: "import" } } });
  return call ? stringValue(namedChildren(call.field("arguments"))[0]) : null;
}

/** The route record an object literal is, or null when it isn't one `findRouteRecords` finds. */
export function routeRecordOf(node: SgNode): RouteRecord | null {
  const object = strip(node);
  if (!object?.is("object")) return null;
  return findRouteRecords(object.getRoot().root()).find((r) => r.node.id() === object.id()) ?? null;
}
