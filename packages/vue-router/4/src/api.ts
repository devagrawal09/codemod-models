// Router instances and the current route as values, and what code does with
// them: router method calls, router properties, global guards and hooks,
// in-component guards, composables, and reads of the current route. In .js/.ts files, in
// .vue <script> blocks, and in template expressions (`$router`, `$route`).

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import {
  apiOf,
  entriesOf,
  fileOf,
  functionOf,
  importsOf,
  isFunction,
  isShadowed,
  keyName,
  lineAt,
  namedChildren,
  paramName,
  paramsOf,
  stringValue,
  strip,
  thisOwner,
  unquote,
  valueOf,
} from "./bindings.ts";
import { findRouteRecords, isRouterCreation } from "./routers.ts";
import { blockOf, scriptRoots } from "./sfc.ts";
import { findDirectives, findInterpolations } from "./template.ts";

/** Every root to read code from: the scripts, then each template expression. */
export function codeRoots(root: SgNode): SgNode[] {
  const roots = [...scriptRoots(root)];
  const top = root.getRoot().root();
  if (blockOf(root)) return roots;
  for (const d of findDirectives(top)) if (d.node) roots.push(d.node);
  for (const i of findInterpolations(top)) if (i.node) roots.push(i.node);
  return roots;
}

/** Nodes of `kind` in every code root of `root` (template expressions included). */
function findAllIn(root: SgNode, kind: string): SgNode[] {
  const out: SgNode[] = [];
  const seen = new Set<string>();
  for (const r of codeRoots(root)) {
    const found = r.is(kind) ? [r, ...r.findAll({ rule: { kind } })] : r.findAll({ rule: { kind } });
    for (const n of found) {
      const key = `${n.getRoot().source().length}:${n.range().start.index}:${n.range().end.index}:${n.getRoot().filename()}:${n.id()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(n);
    }
  }
  return out;
}

function inTemplate(node: SgNode): boolean {
  const block = blockOf(node);
  return !!block && block.kind !== "script";
}

// ---------------------------------------------------------------- router values

/** How an expression is known to be a router. */
export type RouterVia = "instance" | "this.$router" | "template" | "useRouter" | "import";

/**
 * How `expr` is known to be a router, or null: `createRouter()` or a name
 * bound to one (in the file, or imported from the module that makes it),
 * `this.$router` (or any `x.$router`), `$router` in a template, or
 * `useRouter()`.
 */
export function routerVia(expr: SgNode | null | undefined): RouterVia | null {
  const node = strip(expr);
  if (!node) return null;
  if (isRouterCreation(node)) return "instance";
  if (node.is("member_expression") && node.field("property")?.text() === "$router") return "this.$router";
  if (node.is("call_expression") && apiOf(node.field("function")) === "useRouter") return "useRouter";
  if (!node.is("identifier")) return null;
  if (node.text() === "$router" && inTemplate(node)) return "template";
  const declarator = localDeclarator(node);
  if (declarator) {
    const value = strip(declarator.field("value"));
    if (!value) return null;
    const via = routerVia(value);
    return via === "instance" ? "instance" : via;
  }
  return importedRouter(node) ? "import" : null;
}

/** Whether `expr` is a router (see `routerVia`). */
export function isRouter(expr: SgNode | null | undefined): boolean {
  return routerVia(expr) !== null;
}

/** The `const x = ...` declarator a name refers to in its file (not a parameter), when nothing reassigns it. */
function localDeclarator(identifier: SgNode): SgNode | null {
  const name = identifier.text();
  if (isParameter(identifier, name)) return null;
  const program = identifier.getRoot().root();
  const declarators = program
    .findAll({ rule: { kind: "variable_declarator", has: { field: "name", kind: "identifier", regex: `^${escape(name)}$` } } })
    .filter((d) => d.field("name")?.text() === name);
  const visible = declarators.filter((d) => {
    const scope = d.ancestors().find((a) => a.is("statement_block") || a.is("program"));
    return !scope || scope.is("program") || identifier.ancestors().some((a) => a.id() === scope.id());
  });
  if (visible.length !== 1) return null;
  const reassigned = program.findAll({ rule: { kind: "assignment_expression" } }).some((a) => a.field("left")?.text() === name);
  return reassigned ? null : visible[0];
}

function isParameter(node: SgNode, name: string): boolean {
  for (const fn of node.ancestors()) {
    if (!isFunction(fn)) continue;
    if (paramsOf(fn).some((p) => paramName(p) === name)) return true;
  }
  return false;
}

const routerModules = new Map<string, boolean>();

/**
 * Whether an imported name is a router: its definition (through symbols()
 * for .js/.ts files) is `createRouter()` or a name bound to one. In a .vue
 * block, which symbols() can't analyze, the default import of a module
 * named `router` (`@/router`, `./router/index`) counts.
 */
function importedRouter(identifier: SgNode): boolean {
  const name = identifier.text();
  const program = identifier.getRoot().root();
  const statement = program
    .children()
    .find((s) => s.is("import_statement") && s.find({ rule: { kind: "identifier", regex: `^${escape(name)}$` } }));
  if (!statement) return false;
  const specifier = unquote(statement.field("source")?.text() ?? "");
  if (!specifier.startsWith(".") && !specifier.startsWith("@/") && !specifier.startsWith("~/")) return false;
  const key = `${fileOf(identifier)}\0${specifier}\0${name}`;
  const cached = routerModules.get(key);
  if (cached !== undefined) return cached;
  let found = false;
  if (!blockOf(identifier)) {
    try {
      const lang = langOf(identifier);
      const definition = symbols(lang as never).definition.get(identifier)?.[0];
      if (definition && definition.node.getRoot().filename() !== identifier.getRoot().filename()) {
        found = definesRouter(definition.node);
      } else found = namedRouterModule(statement, name, specifier);
    } catch {
      found = namedRouterModule(statement, name, specifier);
    }
  } else found = namedRouterModule(statement, name, specifier);
  routerModules.set(key, found);
  return found;
}

function langOf(node: SgNode): string {
  const file = node.getRoot().filename();
  if (file.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(file)) return "typescript";
  return "javascript";
}

function escape(text: string): string {
  return text.replace(/[$]/g, "\\$");
}

/** The default import of a module whose last segment is `router` (or `router/index`). */
function namedRouterModule(statement: SgNode, name: string, specifier: string): boolean {
  const clause = statement.children().find((c) => c.is("import_clause"));
  const isDefault = namedChildren(clause).some((p) => p.is("identifier") && p.text() === name);
  return isDefault && /(^|\/)router(\/index)?(\.[jt]s)?$/.test(specifier);
}

function definesRouter(node: SgNode): boolean {
  let current: SgNode | null = node;
  if (current.is("export_statement")) current = current.field("value") ?? current.field("declaration");
  if (current?.is("identifier")) {
    const parent = current.parent();
    if (parent?.is("variable_declarator")) current = parent;
    else {
      const declarator = localDeclarator(current);
      if (declarator) current = declarator;
    }
  }
  if (current?.is("variable_declarator")) current = strip(current.field("value"));
  return !!current && isRouterCreation(strip(current)!);
}

// ---------------------------------------------------------------- route values

/** How an expression is known to be a route location. */
export type RouteVia = "this.$route" | "template" | "useRoute" | "guard" | "currentRoute" | "watcher";

/**
 * How `expr` is known to be a route location, or null: `this.$route` (or
 * any `x.$route`), `$route` in a template, `useRoute()` or a name bound
 * to it, `router.currentRoute.value`,
 * or a guard's `to`/`from` parameter (global, per-route, in-component, or
 * a `$route` watcher's).
 */
export function routeVia(expr: SgNode | null | undefined): RouteVia | null {
  const node = strip(expr);
  if (!node) return null;
  if (node.is("member_expression")) {
    const property = node.field("property")?.text();
    if (property === "$route") return "this.$route";
    if (property === "value") {
      const object = strip(node.field("object"));
      if (object?.is("member_expression") && object.field("property")?.text() === "currentRoute" && isRouter(object.field("object"))) return "currentRoute";
    }
    return null;
  }
  if (node.is("call_expression") && apiOf(node.field("function")) === "useRoute") return "useRoute";
  if (!node.is("identifier")) return null;
  const name = node.text();
  if (name === "$route" && inTemplate(node)) return "template";
  const fn = node.ancestors().find((a) => isFunction(a) && paramsOf(a).some((p) => paramName(p) === name));
  if (fn) {
    const index = paramsOf(fn).findIndex((p) => paramName(p) === name);
    const role = guardRole(fn);
    if (role && index <= 1) return role;
    return null;
  }
  const declarator = localDeclarator(node);
  if (declarator) return routeVia(declarator.field("value"));
  return null;
}

/** Whether `fn` is a guard (its first two parameters are routes), and of which kind. */
function guardRole(fn: SgNode): RouteVia | null {
  const parent = fn.parent();
  // router.beforeEach(fn), afterEach, beforeResolve
  if (parent?.is("arguments")) {
    const call = parent.parent();
    const callee = strip(call?.field("function"));
    if (callee?.is("member_expression") && GUARD_METHODS.includes(callee.field("property")?.text() ?? "") && isRouter(callee.field("object"))) {
      return "guard";
    }
    if (call && COMPOSABLE_GUARDS.includes(apiOf(call.field("function")) ?? "")) return "guard";
    return null;
  }
  // beforeRouteEnter(to, from, next) {}, beforeEnter: (to, from, next) => {}
  const key = fn.is("method_definition") ? fn.field("name")?.text() : parent?.is("pair") ? keyName(parent) : null;
  if (key && (COMPONENT_GUARDS.includes(key) || key === "beforeEnter")) return "guard";
  // watch: { $route(to, from) {} }
  if (key === "$route" || key === "'$route'") return "watcher";
  return null;
}

/** Whether `expr` is a route location (see `routeVia`). */
export function isRoute(expr: SgNode | null | undefined): boolean {
  return routeVia(expr) !== null;
}

// ---------------------------------------------------------------- router calls

export const NAVIGATION_METHODS = ["push", "replace", "go", "back", "forward"];
export const RESOLUTION_METHODS = ["resolve"];
export const ROUTES_METHODS = ["addRoute", "removeRoute", "hasRoute", "getRoutes", "clearRoutes"];
export const GUARD_METHODS = ["beforeEach", "beforeResolve", "afterEach"];
export const HOOK_METHODS = ["isReady", "onError", "install"];
const ROUTER_METHODS = [...NAVIGATION_METHODS, ...RESOLUTION_METHODS, ...ROUTES_METHODS, ...GUARD_METHODS, ...HOOK_METHODS];

export type RouterMethodKind = "navigation" | "resolution" | "routes" | "guard" | "hook";

export interface RouterCall {
  /** The call. */
  node: SgNode;
  /** `push`, `addRoute`, `isReady`... */
  method: string;
  kind: RouterMethodKind;
  /** The router the method is called on. */
  receiverNode: SgNode;
  receiver: RouterVia;
  argNodes: SgNode[];
  /** Whether the call is in a template expression. */
  inTemplate: boolean;
  file: string;
  line: number;
}

function kindOf(method: string): RouterMethodKind {
  if (NAVIGATION_METHODS.includes(method)) return "navigation";
  if (RESOLUTION_METHODS.includes(method)) return "resolution";
  if (ROUTES_METHODS.includes(method)) return "routes";
  if (GUARD_METHODS.includes(method)) return "guard";
  return "hook";
}

/** Every call of a router method in `root` (scripts and template expressions); `methods` narrows them. */
export function findRouterCalls(root: SgNode, methods: readonly string[] = ROUTER_METHODS): RouterCall[] {
  const calls: RouterCall[] = [];
  for (const node of findAllIn(root, "call_expression")) {
    const callee = strip(node.field("function"));
    if (!callee?.is("member_expression")) continue;
    const method = callee.field("property")?.text() ?? "";
    if (!methods.includes(method)) continue;
    const receiverNode = callee.field("object")!;
    const receiver = routerVia(receiverNode);
    if (!receiver) continue;
    calls.push({
      node,
      method,
      kind: kindOf(method),
      receiverNode,
      receiver,
      argNodes: namedChildren(node.field("arguments")),
      inTemplate: inTemplate(node),
      file: fileOf(node),
      line: lineAt(node),
    });
  }
  return calls;
}

export const ROUTER_PROPERTIES = ["currentRoute", "options", "listening"];

export interface RouterProperty {
  /** The member expression (`router.currentRoute`). */
  node: SgNode;
  property: string;
  receiverNode: SgNode;
  receiver: RouterVia;
  /** Whether it is assigned to (`router.listening = false`). */
  written: boolean;
  inTemplate: boolean;
  file: string;
  line: number;
}

/** Every read (or write) of a router property in `root`: `currentRoute`, `options`, `listening`. */
export function findRouterProperties(root: SgNode, properties: readonly string[] = ROUTER_PROPERTIES): RouterProperty[] {
  const found: RouterProperty[] = [];
  for (const node of findAllIn(root, "member_expression")) {
    const property = node.field("property")?.text() ?? "";
    if (!properties.includes(property)) continue;
    const receiverNode = node.field("object")!;
    const receiver = routerVia(receiverNode);
    if (!receiver) continue;
    const parent = node.parent();
    found.push({
      node,
      property,
      receiverNode,
      receiver,
      written: !!parent?.is("assignment_expression") && parent.field("left")?.id() === node.id(),
      inTemplate: inTemplate(node),
      file: fileOf(node),
      line: lineAt(node),
    });
  }
  return found;
}

// ---------------------------------------------------------------- guards and hooks

export interface GlobalGuard {
  /** The `router.beforeEach(...)` call. */
  node: SgNode;
  kind: "beforeEach" | "beforeResolve" | "afterEach";
  /** The guard function (or what is passed). */
  handlerNode: SgNode | null;
  routerNode: SgNode;
  /** Whether the guard takes `next` (a third parameter). */
  usesNext: boolean;
  file: string;
  line: number;
}

export function findGlobalGuards(root: SgNode): GlobalGuard[] {
  return findRouterCalls(root, GUARD_METHODS).map((call) => {
    const handler = call.argNodes[0] ?? null;
    const fn = functionOf(handler);
    return {
      node: call.node,
      kind: call.method as GlobalGuard["kind"],
      handlerNode: handler,
      routerNode: call.receiverNode,
      usesNext: !!fn && paramsOf(fn).length >= 3,
      file: call.file,
      line: call.line,
    };
  });
}

export interface ReadyHook {
  /** The `router.isReady()` or `router.onError(...)` call. */
  node: SgNode;
  kind: "isReady" | "onError";
  /** `onError`'s handler; null for `isReady()`. */
  callbackNode: SgNode | null;
  routerNode: SgNode;
  file: string;
  line: number;
}

export function findHooks(root: SgNode): ReadyHook[] {
  return findRouterCalls(root, ["isReady", "onError"]).map((call) => ({
    node: call.node,
    kind: call.method as ReadyHook["kind"],
    callbackNode: call.method === "onError" ? (call.argNodes[0] ?? null) : null,
    routerNode: call.receiverNode,
    file: call.file,
    line: call.line,
  }));
}

export const COMPONENT_GUARDS = ["beforeRouteEnter", "beforeRouteUpdate", "beforeRouteLeave"];
export const COMPOSABLE_GUARDS = ["onBeforeRouteLeave", "onBeforeRouteUpdate"];

export interface ComponentGuard {
  /** The options entry (`beforeRouteEnter(to, from, next) {}`), or the composable call. */
  node: SgNode;
  kind: "beforeRouteEnter" | "beforeRouteUpdate" | "beforeRouteLeave" | "onBeforeRouteLeave" | "onBeforeRouteUpdate";
  /** The guard function, or what is passed. */
  handlerNode: SgNode | null;
  /** The options object the entry is in; null for a composable. */
  componentNode: SgNode | null;
  /** Whether the options object is a mixin (`Vue.mixin({...})`, or listed in a `mixins: [...]` in its file). */
  inMixin: boolean;
  usesNext: boolean;
  file: string;
  line: number;
}

/** In-component guards: `beforeRouteEnter/Update/Leave` options and `onBeforeRouteLeave/Update` calls. */
export function findComponentGuards(root: SgNode): ComponentGuard[] {
  const guards: ComponentGuard[] = [];
  for (const script of scriptRoots(root)) {
    for (const object of script.findAll({ rule: { kind: "object" } })) {
      for (const entry of entriesOf(object)) {
        const key = keyName(entry);
        if (!key || !COMPONENT_GUARDS.includes(key)) continue;
        const handler = valueOf(entry);
        const fn = functionOf(handler);
        guards.push({
          node: entry,
          kind: key as ComponentGuard["kind"],
          handlerNode: handler,
          componentNode: object,
          inMixin: isMixin(object),
          usesNext: !!fn && paramsOf(fn).length >= 3,
          file: fileOf(entry),
          line: lineAt(entry),
        });
      }
    }
    for (const call of script.findAll({ rule: { kind: "call_expression" } })) {
      const api = apiOf(call.field("function"));
      if (!api || !COMPOSABLE_GUARDS.includes(api)) continue;
      const handler = namedChildren(call.field("arguments"))[0] ?? null;
      const fn = functionOf(handler);
      guards.push({
        node: call,
        kind: api as ComponentGuard["kind"],
        handlerNode: handler,
        componentNode: null,
        inMixin: false,
        usesNext: !!fn && paramsOf(fn).length >= 3,
        file: fileOf(call),
        line: lineAt(call),
      });
    }
  }
  return guards;
}

function isMixin(object: SgNode): boolean {
  const parent = object.parent();
  if (parent?.is("arguments")) {
    const callee = strip(parent.parent()?.field("function"));
    if (callee?.is("member_expression") && callee.field("property")?.text() === "mixin") return true;
  }
  const declarator = parent?.is("variable_declarator") ? parent : null;
  const name = declarator?.field("name")?.text();
  if (!name) return false;
  return object
    .getRoot()
    .root()
    .findAll({ rule: { kind: "pair" } })
    .some((pair) => keyName(pair) === "mixins" && namedChildren(strip(pair.field("value"))).some((m) => m.text() === name));
}

/** Per-route `beforeEnter` guards in route records. */
export interface RouteGuard {
  /** The guard (a function, or an array of them). */
  node: SgNode;
  /** The record it belongs to. */
  recordNode: SgNode;
  file: string;
  line: number;
}

export function findRouteGuards(root: SgNode): RouteGuard[] {
  return findRouteRecords(root)
    .filter((r) => r.beforeEnterNode)
    .map((r) => ({ node: r.beforeEnterNode!, recordNode: r.node, file: r.file, line: lineAt(r.beforeEnterNode!) }));
}

// ---------------------------------------------------------------- route reads

export const ROUTE_PROPERTIES = ["path", "name", "params", "query", "hash", "fullPath", "meta", "matched", "redirectedFrom", "href"];

export interface RouteRead {
  /** The read: `this.$route.params.username` (the outermost member read), or the route itself for a bare use. */
  node: SgNode;
  /** `params`, `query`, `hash`, `fullPath`, `meta`, `matched`, `path`, `name`, `redirectedFrom`; null for a bare use. */
  property: string | null;
  /** The key read off `params`, `query` or `meta` (`username`), when static. */
  key: string | null;
  /** The route expression (`this.$route`, `$route`, `route`, `to`). */
  routeNode: SgNode;
  via: RouteVia;
  inTemplate: boolean;
  file: string;
  line: number;
}

/** Every read of a route location in `root`: `this.$route` and `$route`, `useRoute()` results, `router.currentRoute.value`, guard `to`/`from`. */
export function findRouteReads(root: SgNode): RouteRead[] {
  const reads: RouteRead[] = [];
  const candidates = [
    ...findAllIn(root, "member_expression").filter((m) => {
      const p = m.field("property")?.text();
      return p === "$route" || p === "value";
    }),
    ...findAllIn(root, "identifier"),
    ...findAllIn(root, "call_expression").filter((c) => apiOf(c.field("function")) === "useRoute"),
  ];
  for (const routeNode of candidates) {
    if (routeNode.is("identifier")) {
      const parent = routeNode.parent();
      // A name being declared, a key, or the property of a member read isn't a use.
      if (parent?.is("member_expression") && parent.field("property")?.id() === routeNode.id()) continue;
      if (parent?.is("variable_declarator") && parent.field("name")?.id() === routeNode.id()) continue;
      if (isDeclaredParam(routeNode)) continue;
    }
    const via = routeVia(routeNode);
    if (!via) continue;
    // `useRoute()` bound to a name is read through the name.
    if (via === "useRoute" && routeNode.is("call_expression") && routeNode.parent()?.is("variable_declarator")) continue;
    let node = routeNode;
    let property: string | null = null;
    let key: string | null = null;
    const parent = node.parent();
    if (parent?.is("member_expression") && parent.field("object")?.id() === node.id()) {
      const name = parent.field("property")?.text() ?? "";
      if (ROUTE_PROPERTIES.includes(name)) {
        property = name;
        node = parent;
        const next = node.parent();
        if ((property === "params" || property === "query" || property === "meta") && next?.field("object")?.id() === node.id()) {
          if (next.is("member_expression")) key = next.field("property")?.text() ?? null;
          else if (next.is("subscript_expression")) key = stringValue(next.field("index"));
          if (key !== null) node = next;
        }
      }
    }
    reads.push({ node, property, key, routeNode, via, inTemplate: inTemplate(routeNode), file: fileOf(routeNode), line: lineAt(routeNode) });
  }
  return reads;
}

function isDeclaredParam(identifier: SgNode): boolean {
  let current: SgNode | null = identifier.parent();
  while (current && (current.is("required_parameter") || current.is("optional_parameter") || current.is("assignment_pattern"))) {
    current = current.parent();
  }
  return !!current && (current.is("formal_parameters") || (isFunction(current) && current.field("parameter")?.id() === identifier.id()));
}

export { isShadowed, importsOf };

// ---------------------------------------------------------------- composables

export const COMPOSABLES = ["useRouter", "useRoute", "useLink"];

export interface ComposableCall {
  /** The `useRoute()` call. */
  node: SgNode;
  api: "useRouter" | "useRoute" | "useLink";
  /** The name the result is bound to, or null. */
  bindingNode: SgNode | null;
  file: string;
  line: number;
}

/** Every `useRouter()`, `useRoute()` and `useLink()` call in `root`'s scripts. */
export function findComposables(root: SgNode): ComposableCall[] {
  return scriptRoots(root)
    .flatMap((s) => s.findAll({ rule: { kind: "call_expression" } }))
    .filter((c) => COMPOSABLES.includes(apiOf(c.field("function")) ?? ""))
    .map((node) => {
      const parent = node.parent();
      const name = parent?.is("variable_declarator") ? parent.field("name") : null;
      return {
        node,
        api: apiOf(node.field("function")) as ComposableCall["api"],
        bindingNode: name ?? null,
        file: fileOf(node),
        line: lineAt(node),
      };
    });
}
