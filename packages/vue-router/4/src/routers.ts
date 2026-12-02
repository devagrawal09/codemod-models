// Routers (`createRouter({...})`), histories, router installs
// (`app.use(router)`) and route records.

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

/** The router options Vue Router 4 reads. */
export const ROUTER_OPTIONS = [
  "history",
  "routes",
  "linkActiveClass",
  "linkExactActiveClass",
  "scrollBehavior",
  "parseQuery",
  "stringifyQuery",
  "sensitive",
  "strict",
  "end",
] as const;

/** The history implementations: `createWebHistory`, `createWebHashHistory`, `createMemoryHistory`. */
export const HISTORIES = { web: "createWebHistory", hash: "createWebHashHistory", memory: "createMemoryHistory" } as const;
export type HistoryKind = keyof typeof HISTORIES;

export interface History {
  /** The `createWebHistory(...)` call. */
  node: SgNode;
  kind: HistoryKind;
  /** The base argument, if any. */
  baseNode: SgNode | null;
  /** The base when it is a literal. */
  base: string | null;
  file: string;
  line: number;
}

/** Every `createWebHistory()`, `createWebHashHistory()` and `createMemoryHistory()` call in `root`'s scripts. */
export function findHistories(root: SgNode): History[] {
  const out: History[] = [];
  for (const script of scriptRoots(root)) {
    for (const node of script.findAll({ rule: { kind: "call_expression" } })) {
      const history = historyOf(node);
      if (history) out.push(history);
    }
  }
  return out;
}

/** The history a call makes, or null. */
export function historyOf(node: SgNode | null | undefined): History | null {
  const call = strip(node);
  if (!call?.is("call_expression")) return null;
  const api = apiOf(call.field("function"));
  const kind = (Object.keys(HISTORIES) as HistoryKind[]).find((k) => HISTORIES[k] === api);
  if (!kind) return null;
  const baseNode = namedChildren(call.field("arguments"))[0] ?? null;
  return { node: call, kind, baseNode, base: stringValue(baseNode), file: fileOf(call), line: lineAt(call) };
}

export interface Router {
  /** The `createRouter(...)` call. */
  node: SgNode;
  file: string;
  line: number;
  /** The argument as written (an object, or an identifier bound to one), or null. */
  optionsNode: SgNode | null;
  /** The options object literal (through a `const` in the same file), or null. */
  objectNode: SgNode | null;
  /** The option keys written in the object, in order. */
  options: string[];
  hasSpread: boolean;
  historyNode: SgNode | null;
  /** The history, when the option is a history call (through a `const` in the file). */
  history: History | null;
  routesNode: SgNode | null;
  linkActiveClassNode: SgNode | null;
  linkExactActiveClassNode: SgNode | null;
  scrollBehaviorNode: SgNode | null;
  parseQueryNode: SgNode | null;
  stringifyQueryNode: SgNode | null;
  sensitiveNode: SgNode | null;
  strictNode: SgNode | null;
  /** The name the router is bound to (`const router = createRouter()`), or null. */
  bindingNode: SgNode | null;
  exported: boolean;
}

/** Every `createRouter(...)` in `root`'s scripts. */
export function findRouters(root: SgNode): Router[] {
  const routers: Router[] = [];
  for (const script of scriptRoots(root)) {
    for (const node of script.findAll({ rule: { kind: "call_expression" } })) {
      if (apiOf(node.field("function")) !== "createRouter") continue;
      routers.push(routerOf(node));
    }
  }
  return routers;
}

function routerOf(node: SgNode): Router {
  const optionsNode = namedChildren(node.field("arguments"))[0] ?? null;
  const stripped = strip(optionsNode);
  const objectNode = stripped?.is("object") ? stripped : localObject(stripped);
  const option = (key: string) => valueOf(entryOf(objectNode, key));
  const historyNode = option("history");
  const historyCall = strip(historyNode)?.is("identifier") ? localValue(strip(historyNode)!) : historyNode;
  const bindingNode = bindingOf(node);
  return {
    node,
    file: fileOf(node),
    line: lineAt(node),
    optionsNode,
    objectNode,
    options: entriesOf(objectNode).map((e) => keyName(e) ?? ""),
    hasSpread: hasSpread(objectNode),
    historyNode,
    history: historyOf(historyCall),
    routesNode: option("routes"),
    linkActiveClassNode: option("linkActiveClass"),
    linkExactActiveClassNode: option("linkExactActiveClass"),
    scrollBehaviorNode: option("scrollBehavior"),
    parseQueryNode: option("parseQuery"),
    stringifyQueryNode: option("stringifyQuery"),
    sensitiveNode: option("sensitive"),
    strictNode: option("strict"),
    bindingNode,
    exported: isExported(node, bindingNode),
  };
}

function localValue(identifier: SgNode): SgNode | null {
  const name = identifier.text();
  const declarators = identifier
    .getRoot()
    .root()
    .findAll({ rule: { kind: "variable_declarator" } })
    .filter((d) => d.field("name")?.text() === name);
  return declarators.length === 1 ? strip(declarators[0].field("value")) : null;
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

/** Whether `node` is `createRouter(...)`. */
export function isRouterCreation(node: SgNode): boolean {
  return node.is("call_expression") && apiOf(node.field("function")) === "createRouter";
}

// ---------------------------------------------------------------- installs

export interface Install {
  /** The `app.use(router)` call. */
  node: SgNode;
  /** The statement the call is, when it is one on its own. */
  statementNode: SgNode | null;
  /** What `.use` is called on (the app). */
  receiverNode: SgNode;
  /** The router passed. */
  pluginNode: SgNode;
  file: string;
  line: number;
}

/** Every `X.use(router)` in `root`'s scripts: a router installed on an app. */
export function findInstalls(root: SgNode): Install[] {
  const installs: Install[] = [];
  for (const script of scriptRoots(root)) {
    for (const node of script.findAll({ rule: { kind: "call_expression" } })) {
      const callee = strip(node.field("function"));
      if (!callee?.is("member_expression") || callee.field("property")?.text() !== "use") continue;
      const plugin = namedChildren(node.field("arguments"))[0];
      if (!plugin || !isRouter(plugin)) continue;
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
export type RouteSource = "router" | "children" | "addRoute" | "typed" | "export";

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
  sensitiveNode: SgNode | null;
  strictNode: SgNode | null;
  /** Whether the path has a param matching anything (`/:pathMatch(.*)*`). */
  isCatchAll: boolean;
  /** The path's params, in order (`pathMatch` in `/:pathMatch(.*)*`). */
  params: string[];
  /** The record's keys, in order. */
  keys: string[];
}

/** Every route record in `root`'s scripts: router routes, children, addRoute, typed and exported route arrays. */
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
      if (method === "addRoute" && args.length >= 1 && args.length <= 2) visitRecord(args[args.length - 1], "addRoute", null);
    }
    // const routes: RouteRecordRaw[] = [...]; const home: RouteRecordRaw = {...}; [...] as RouteRecordRaw[]
    for (const declarator of script.findAll({ rule: { kind: "variable_declarator" } })) {
      const annotation = declarator.field("type");
      if (!annotation || !isRouteRecordType(annotation)) continue;
      const value = strip(declarator.field("value"));
      if (value?.is("array")) visitArray(value, "typed", null);
      else if (value?.is("object")) visitRecord(value, "typed", null);
    }
    for (const cast of findAllKinds(script, ["as_expression", "satisfies_expression"])) {
      const [value, type] = namedChildren(cast);
      if (!type || !isRouteRecordType(type)) continue;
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

/** Whether a type annotation names `RouteRecordRaw` (`RouteRecordRaw[]`, `Array<RouteRecordRaw>`). */
function isRouteRecordType(node: SgNode): boolean {
  const names = [node, ...findAllKinds(node, ["type_identifier", "nested_type_identifier"])];
  return names.some((n) => (n.is("type_identifier") || n.is("nested_type_identifier")) && apiOf(n) === "RouteRecordRaw");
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
    sensitiveNode: value("sensitive"),
    strictNode: value("strict"),
    isCatchAll: path !== null && /:[A-Za-z_$][\w$]*\(\.\*\)/.test(path),
    params: path === null ? [] : [...path.matchAll(/:([A-Za-z_$][\w$]*)/g)].map((m) => m[1]),
    keys: entriesOf(object).map((e) => keyName(e) ?? ""),
  };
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
