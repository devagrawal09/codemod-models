import type { SgNode } from "codemod/ast-grep";
import { lookup, type Lookup } from "codemod/semantic";
import {
  apiOf,
  args,
  definitionOf,
  findApiCalls,
  isApi,
  isFunction,
  mergePath,
  paramTypeOf,
  parameterOf,
  stringOf,
  unwrap,
  usesOf,
  valueOf,
} from "./bindings.ts";

/** The HTTP methods Hono 3 gives an app a method for, besides `all` and `on`. */
export const METHODS = ["get", "post", "put", "delete", "options", "patch"] as const;
const ROUTE_METHODS = new Set<string>([...METHODS, "all"]);
/** App methods that return the same app, so a chain keeps registering on it. */
const SAME_APP = new Set<string>([...METHODS, "all", "on", "use", "route", "mount", "onError", "notFound", "head"]);
/** `route(path)` without an app is `basePath(path)`: a new app with the base merged. */
const isBareRoute = (call: SgNode, method: string) => method === "route" && args(call).length < 2;

/** A `new Hono()`. */
export interface App {
  /** The `new Hono(...)` expression: the app's identity in every other record. */
  node: SgNode;
  /** The name it is declared with (`const app = new Hono()`), or null. */
  nameNode: SgNode | null;
  /** How its module exports it: `"default"`, the export name, or null. */
  exportName: string | null;
  /** The base path chained right onto it (`new Hono().basePath("/api")`), `"/"` when none, null when not static. */
  basePath: string | null;
  /** `Env` in `new Hono<Env>()`, or null. */
  envTypeNode: SgNode | null;
  /** The options object (`{ strict: false }`), or null. */
  optionsNode: SgNode | null;
}

/** Where a call on an app lands: the app, and the base path in effect for that call. */
interface Receiver {
  /** The app's `new Hono()`, or null when the receiver is a parameter typed `Hono`. */
  appNode: SgNode | null;
  /** The base path in effect, null when not static or unknown. */
  base: string | null;
  /** The Hono instance the call runs on (a `basePath()` call makes a new one): for Hono's current path. */
  instance: string;
}

/** A route: `app.get(path, ...handlers)`, `app.all(...)`, `app.on(methods, paths, ...handlers)`. */
export interface Route {
  /** The call. */
  node: SgNode;
  /** The app's `new Hono()`, or null when the call is on a parameter typed `Hono`. */
  appNode: SgNode | null;
  /** Upper-case methods: `["GET"]`, `["ALL"]`, `["GET", "POST"]`, custom ones from `on()`. Empty when not static. */
  methods: string[];
  /** The paths it registers, as written; null when one is not static. A call with no path takes the app's current path. */
  paths: string[] | null;
  /** The path argument, or null when the call has none (Hono reuses the last path set on the app). */
  pathNode: SgNode | null;
  /** The base path in effect for the call (`"/"` by default), null when not static. */
  basePath: string | null;
  /** The paths as the app routes them (base path merged in), null when not static. */
  fullPaths: string[] | null;
  /** Every handler argument, in order: middleware first, the handler last. */
  handlerNodes: SgNode[];
  /** The last handler argument, or null. */
  handlerNode: SgNode | null;
  /** The handler arguments before the last: route-level middleware (validators). */
  middlewareNodes: SgNode[];
}

/** `app.use(path?, ...handlers)`. */
export interface Middleware {
  node: SgNode;
  appNode: SgNode | null;
  /** The path it applies to, as written, or the app's current path when none is given (`"/"` at first); null when not static. Relative to the base path. */
  path: string | null;
  pathNode: SgNode | null;
  basePath: string | null;
  fullPath: string | null;
  handlerNodes: SgNode[];
}

/** `app.route(path, subApp)` or `app.mount(path, fetch)`. */
export interface Mount {
  node: SgNode;
  /** `"route"` for a Hono app, `"mount"` for another framework's fetch handler. */
  kind: "route" | "mount";
  appNode: SgNode | null;
  path: string | null;
  pathNode: SgNode | null;
  basePath: string | null;
  fullPath: string | null;
  /** The mounted argument: the sub-app expression, or the fetch handler. */
  targetNode: SgNode | null;
  /** The mounted app's `new Hono()`, in any workspace file, or null. */
  subAppNode: SgNode | null;
}

/** `app.onError(handler)` or `app.notFound(handler)`. */
export interface ErrorHandler {
  node: SgNode;
  kind: "onError" | "notFound";
  appNode: SgNode | null;
  handlerNode: SgNode | null;
}

/** One line of an app's route table: a route or middleware with its full path through every mount. */
export interface TableEntry {
  /** The route or `use` call. */
  node: SgNode;
  kind: "route" | "middleware";
  methods: string[];
  /** Full paths as the top app routes them; null when one piece is not static. */
  paths: string[] | null;
  handlerNodes: SgNode[];
  /** The app the call is on. */
  appNode: SgNode | null;
  /** The `route()` calls that bring it into the top app, outermost first. */
  mountNodes: SgNode[];
}

/** The `new Hono()` (or `Hono`-typed parameter) an expression evaluates to, through chains, names and imports. */
function receiverOf(expression: SgNode | null | undefined, depth = 0): Receiver | null {
  return resolveReceiver(expression, depth, new Map());
}

function resolveReceiver(expression: SgNode | null | undefined, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const node = unwrap(expression);
  if (!node || depth > 12) return null;
  const key = node.key();
  if (receivers.has(key)) return receivers.get(key)!;
  receivers.set(key, null); // cycles
  const result = computeReceiver(node, depth, receivers);
  receivers.set(key, result);
  return result;
}

function computeReceiver(node: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  if (node.is("new_expression")) {
    if (!isApi(node.field("constructor"), "Hono")) return null;
    return { appNode: node, base: "/", instance: node.key() };
  }
  if (node.is("call_expression")) {
    const callee = node.field("function");
    if (callee?.is("identifier")) return returnedApp(callee, depth, receivers);
    if (!callee?.is("member_expression")) return null;
    const method = callee.field("property")?.text() ?? "";
    const inner = resolveReceiver(callee.field("object"), depth + 1, receivers);
    if (!inner) return null;
    if (SAME_APP.has(method) && !isBareRoute(node, method)) return inner;
    if (method === "basePath" || isBareRoute(node, method)) {
      const path = stringOf(args(node)[0]);
      const base = inner.base !== null && path !== null ? mergePath(inner.base, path) : null;
      return { appNode: inner.appNode, base, instance: node.key() };
    }
    return null;
  }
  if (node.is("identifier")) {
    const value = valueOf(node);
    if (value) return resolveReceiver(value, depth + 1, receivers);
    const param = parameterOf(node);
    const type = param && paramTypeOf(param);
    const named = type?.is("generic_type") ? type.field("name") : type;
    if (named && isApi(named, "Hono")) return { appNode: null, base: null, instance: param!.key() };
    return null;
  }
  return null;
}

/** The app a function returns, when the call's function is one the analysis resolves (`appInstallCallback("slack")`). */
function returnedApp(callee: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const fn = valueOf(callee);
  if (!fn || !isFunction(fn)) return null;
  const body = fn.field("body");
  if (!body) return null;
  if (!body.is("statement_block")) return resolveReceiver(body, depth + 1, receivers);
  for (const statement of body.findAll({ rule: { kind: "return_statement" } })) {
    // Returns inside a nested function belong to it.
    if (statement.ancestors().find((a) => isFunction(a))?.key() !== fn.key()) continue;
    const found = resolveReceiver(statement.children().find((c) => c.isNamed() && !c.is("comment")), depth + 1, receivers);
    if (found) return found;
  }
  return null;
}

/** The app's `new Hono()` an expression evaluates to (an app name, a chain on it, an imported app), or null. */
export function appNodeOf(node: SgNode | null | undefined): SgNode | null {
  return receiverOf(node)?.appNode ?? null;
}

/** The base path chained right onto a `new Hono()`, `"/"` when none, null when not static. */
function ownBasePath(newExpression: SgNode): string | null {
  let base: string | null = "/";
  let current = newExpression;
  for (;;) {
    const member = unwrap(current.parent());
    const call = member?.is("member_expression") ? member.parent() : null;
    if (!member || !call?.is("call_expression") || member.field("object")?.key() !== current.key()) break;
    const method = member.field("property")?.text();
    if (method === "basePath" || (method && isBareRoute(call, method))) {
      const path = stringOf(args(call)[0]);
      base = base !== null && path !== null ? mergePath(base, path) : null;
    } else if (!method || !SAME_APP.has(method)) break;
    current = call;
  }
  return base;
}

/** The outermost expression a `new Hono()` is part of through app chains (what gets assigned or exported). */
function chainTop(newExpression: SgNode): SgNode {
  let current = newExpression;
  for (;;) {
    let parent = current.parent();
    while (parent && unwrap(parent)?.key() === current.key() && parent.key() !== current.key()) parent = parent.parent();
    const member = parent?.is("member_expression") ? parent : null;
    const call = member?.parent();
    if (!member || !call?.is("call_expression") || unwrap(member.field("object"))?.key() !== unwrap(current)?.key()) return current;
    const method = member.field("property")?.text() ?? "";
    if (!SAME_APP.has(method) && method !== "basePath") return current;
    current = call;
  }
}

function appRecord(node: SgNode): App {
  const top = chainTop(node);
  let holder = top.parent();
  while (holder && (holder.is("parenthesized_expression") || holder.is("as_expression") || holder.is("satisfies_expression"))) holder = holder.parent();
  let nameNode: SgNode | null = null;
  let exportName: string | null = null;
  if (holder?.is("variable_declarator") && holder.field("name")?.is("identifier")) {
    nameNode = holder.field("name")!;
    const statement = holder.parent()?.parent();
    if (statement?.is("export_statement")) exportName = nameNode.text();
    else if (nameNode) {
      const program = node.getRoot().root();
      for (const exp of program.children().filter((s) => s.is("export_statement"))) {
        const value = exp.field("value");
        if (value?.is("identifier") && value.text() === nameNode.text()) exportName = "default";
        for (const spec of exp.findAll({ rule: { kind: "export_specifier" } })) {
          if (!exp.field("source") && spec.field("name")?.text() === nameNode.text()) exportName = spec.field("alias")?.text() ?? nameNode.text();
        }
      }
    }
  } else if (holder?.is("export_statement")) {
    exportName = "default";
  }
  const typeArgs = node.field("type_arguments");
  return {
    node,
    nameNode,
    exportName,
    basePath: ownBasePath(node),
    envTypeNode: typeArgs?.children().find((c) => c.isNamed()) ?? null,
    optionsNode: args(node)[0] ?? null,
  };
}

/** Every `new Hono()` in `node`'s subtree. */
export function findApps(node: SgNode): App[] {
  return findApiCalls(node, ["Hono"])
    .filter((c) => c.node.is("new_expression"))
    .map((c) => appRecord(c.node));
}

/** The app an expression evaluates to (its name, a chain on it, an imported app), in any workspace file, or null. */
export function appOf(node: SgNode | null | undefined): App | null {
  const app = appNodeOf(node);
  return app ? appRecord(app) : null;
}

// ---- Calls on apps --------------------------------------------------------------------

interface AppCall {
  call: SgNode;
  method: string;
  receiver: Receiver;
}

const APP_METHODS = new Set<string>([...SAME_APP]);

/** Calls in `node`'s subtree of an app method (`get`, `use`, `route`, ...) whose receiver is a Hono app. */
function appCalls(node: SgNode): AppCall[] {
  const out: AppCall[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    const callee = call.field("function")!;
    const method = callee.field("property")?.text() ?? "";
    if (!APP_METHODS.has(method)) continue;
    const receiver = receiverOf(callee.field("object"));
    if (receiver) out.push({ call, method, receiver });
  }
  return out;
}

/** The position of a call's method name, which orders chained calls as they run. */
function order(call: SgNode): number {
  return call.field("function")?.field("property")?.range().start.index ?? call.range().start.index;
}

function routesAndMiddleware(node: SgNode): { routes: Route[]; middleware: Middleware[] } {
  const routes: Route[] = [];
  const middleware: Middleware[] = [];
  // Hono keeps a current path per app instance: a route call with no path reuses it.
  const current = new Map<string, string | null>();
  const calls = appCalls(node.getRoot().root()).sort((a, b) => order(a.call) - order(b.call));
  const wanted = new Set(node.findAll({ rule: { kind: "call_expression" } }).map((c) => c.key()));
  if (node.is("call_expression")) wanted.add(node.key());
  for (const { call, method, receiver } of calls) {
    const list = args(call);
    const base = receiver.base;
    const full = (paths: string[] | null) => (paths && base !== null ? paths.map((p) => mergePath(base, p)) : null);
    if (ROUTE_METHODS.has(method)) {
      const first = list[0];
      const isPath = !!first && isPathArgument(first);
      if (isPath) current.set(receiver.instance, stringOf(first));
      const path = current.has(receiver.instance) ? current.get(receiver.instance)! : "/";
      const handlers = isPath ? list.slice(1) : list;
      if (wanted.has(call.key())) {
        const paths = path === null ? null : [path];
        routes.push(route(call, receiver, [method.toUpperCase()], paths, isPath ? first : null, full(paths), handlers));
      }
    } else if (method === "on") {
      const [methodArg, pathArg, ...handlers] = list;
      const methods = stringsOf(methodArg)?.map((m) => m.toUpperCase()) ?? [];
      const paths = stringsOf(pathArg);
      current.set(receiver.instance, paths ? (paths.at(-1) ?? null) : null);
      if (wanted.has(call.key())) routes.push(route(call, receiver, methods, paths, pathArg ?? null, full(paths), handlers));
    } else if (method === "use") {
      const first = list[0];
      const isPath = !!first && isPathArgument(first);
      // Without a path, Hono 3 registers middleware at the app's current path ("/" at first).
      const path = isPath ? stringOf(first) : current.has(receiver.instance) ? current.get(receiver.instance)! : "/";
      if (isPath) current.set(receiver.instance, path);
      if (wanted.has(call.key())) {
        middleware.push({
          node: call,
          appNode: receiver.appNode,
          path,
          pathNode: isPath ? first : null,
          basePath: base,
          fullPath: path !== null && base !== null ? mergePath(base, path) : null,
          handlerNodes: isPath ? list.slice(1) : list,
        });
      }
    }
  }
  return { routes, middleware };
}

function route(call: SgNode, receiver: Receiver, methods: string[], paths: string[] | null, pathNode: SgNode | null, fullPaths: string[] | null, handlers: SgNode[]): Route {
  return {
    node: call,
    appNode: receiver.appNode,
    methods,
    paths,
    pathNode,
    basePath: receiver.base,
    fullPaths,
    handlerNodes: handlers,
    handlerNode: handlers.at(-1) ?? null,
    middlewareNodes: handlers.slice(0, -1),
  };
}

/** Whether a route call's first argument is its path (Hono checks `typeof arg === "string"`). */
function isPathArgument(node: SgNode): boolean {
  const value = unwrap(node);
  if (!value) return false;
  if (value.is("string") || value.is("template_string")) return true;
  if (value.is("identifier")) {
    const bound = valueOf(value);
    if (bound) return bound.is("string") || bound.is("template_string") || stringOf(bound) !== null;
    return false;
  }
  return value.is("binary_expression") || value.is("member_expression");
}

/** A string, or an array of strings, as a list; null when not static. */
function stringsOf(node: SgNode | undefined): string[] | null {
  const value = unwrap(node);
  if (!value) return null;
  if (value.is("array")) {
    const items = value.children().filter((c) => c.isNamed() && !c.is("comment"));
    const out = items.map((i) => stringOf(i));
    return out.every((s): s is string => s !== null) ? out : null;
  }
  const one = stringOf(value);
  return one === null ? null : [one];
}

/** Routes (`get`, `post`, ..., `all`, `on`) on Hono apps in `node`'s subtree, in the order they run. */
export function findRoutes(node: SgNode): Route[] {
  return routesAndMiddleware(node).routes;
}

/** `use()` calls on Hono apps in `node`'s subtree, in the order they run. */
export function findMiddleware(node: SgNode): Middleware[] {
  return routesAndMiddleware(node).middleware;
}

/** `route()` and `mount()` calls on Hono apps in `node`'s subtree. */
export function findMounts(node: SgNode): Mount[] {
  return appCalls(node)
    .filter((c) => (c.method === "route" && !isBareRoute(c.call, c.method)) || c.method === "mount")
    .sort((a, b) => order(a.call) - order(b.call))
    .map(({ call, method, receiver }) => {
      const [pathNode, target] = args(call);
      const path = stringOf(pathNode);
      return {
        node: call,
        kind: method as "route" | "mount",
        appNode: receiver.appNode,
        path,
        pathNode: pathNode ?? null,
        basePath: receiver.base,
        fullPath: path !== null && receiver.base !== null ? mergePath(receiver.base, path) : null,
        targetNode: target ?? null,
        subAppNode: method === "route" ? appNodeOf(target) : null,
      };
    });
}

/** `onError()` and `notFound()` calls on Hono apps in `node`'s subtree. */
export function findErrorHandlers(node: SgNode): ErrorHandler[] {
  return appCalls(node)
    .filter((c) => c.method === "onError" || c.method === "notFound")
    .sort((a, b) => order(a.call) - order(b.call))
    .map(({ call, method, receiver }) => ({
      node: call,
      kind: method as "onError" | "notFound",
      appNode: receiver.appNode,
      handlerNode: args(call)[0] ?? null,
    }));
}

// ---- Across files ---------------------------------------------------------------------

/** The files an app's calls can be in: its own, and every file that uses its name. */
function callSitesOf(appNode: SgNode): SgNode[] {
  const roots = new Map<string, SgNode>([[appNode.getRoot().filename(), appNode.getRoot().root()]]);
  const app = appRecord(appNode);
  if (app.nameNode) {
    for (const use of usesOf(app.nameNode)) roots.set(use.getRoot().filename(), use.getRoot().root());
  }
  return [...roots.values()];
}

function isTopLevel(node: SgNode): boolean {
  return !node.ancestors().some((a) => a.is("arrow_function") || a.is("function_expression") || a.is("function_declaration") || a.is("method_definition"));
}

/**
 * Every route and middleware an app serves, through its `route()` mounts in
 * any workspace file, each with its full path as the app routes it. A
 * sub-app's routes registered after the `route()` call (in the same module)
 * are not part of it, as in Hono.
 */
export function routeTable(app: App | SgNode): TableEntry[] {
  const appNode = "getRoot" in app ? app : app.node;
  return tableOf(appNode, "/", [], new Set());
}

function tableOf(appNode: SgNode, prefix: string | null, mounts: SgNode[], seen: Set<string>): TableEntry[] {
  if (seen.has(appNode.key())) return [];
  seen.add(appNode.key());
  const out: TableEntry[] = [];
  const mine = (record: { appNode: SgNode | null }) => record.appNode?.key() === appNode.key();
  const before = (call: SgNode) => {
    const mount = mounts.at(-1);
    if (!mount || mount.getRoot().filename() !== call.getRoot().filename()) return true;
    if (!isTopLevel(mount) || !isTopLevel(call)) return true;
    return order(call) < mount.range().start.index;
  };
  const items: { at: number; entry: () => TableEntry[] }[] = [];
  for (const root of callSitesOf(appNode)) {
    const { routes, middleware } = routesAndMiddleware(root);
    for (const r of routes.filter(mine).filter((r) => before(r.node))) {
      items.push({
        at: order(r.node),
        entry: () => [{
          node: r.node,
          kind: "route",
          methods: r.methods,
          paths: r.fullPaths && prefix !== null ? r.fullPaths.map((p) => mergePath(prefix, p)) : null,
          handlerNodes: r.handlerNodes,
          appNode,
          mountNodes: mounts,
        }],
      });
    }
    for (const m of middleware.filter(mine).filter((m) => before(m.node))) {
      items.push({
        at: order(m.node),
        entry: () => [{
          node: m.node,
          kind: "middleware",
          methods: ["ALL"],
          paths: m.fullPath !== null && prefix !== null ? [mergePath(prefix, m.fullPath)] : null,
          handlerNodes: m.handlerNodes,
          appNode,
          mountNodes: mounts,
        }],
      });
    }
    for (const mount of findMounts(root).filter(mine).filter((m) => before(m.node))) {
      if (mount.kind !== "route" || !mount.subAppNode) continue;
      const sub = mount.subAppNode;
      const subPrefix = prefix !== null && mount.fullPath !== null ? mergePath(prefix, mount.fullPath) : null;
      items.push({ at: order(mount.node), entry: () => tableOf(sub, subPrefix, [...mounts, mount.node], seen) });
    }
  }
  for (const item of items.sort((a, b) => a.at - b.at)) out.push(...item.entry());
  return out;
}

/** App → the apps it mounts with `route()`, across files, as a lookup to `crawl()` with. Edges carry the mount `path`. */
export function mountsLookup(apps: Iterable<App | SgNode>): Lookup<SgNode, SgNode, { path: string | null; site: SgNode }> {
  const edges: [SgNode, SgNode, { path: string | null; site: SgNode }][] = [];
  const queue = [...apps].map((a) => ("getRoot" in a ? a : a.node));
  const seen = new Set<string>();
  while (queue.length) {
    const appNode = queue.shift()!;
    if (seen.has(appNode.key())) continue;
    seen.add(appNode.key());
    for (const root of callSitesOf(appNode)) {
      for (const mount of findMounts(root)) {
        if (mount.appNode?.key() !== appNode.key() || !mount.subAppNode) continue;
        edges.push([appNode, mount.subAppNode, { path: mount.path, site: mount.node }]);
        queue.push(mount.subAppNode);
      }
    }
  }
  return lookup(edges);
}

export { apiOf };



/** A member of an app read or called, other than the ones that register routes. */
export interface AppUse {
  /** The member expression (`app.showRoutes`). */
  node: SgNode;
  /** The call, when the member is called; null otherwise. */
  callNode: SgNode | null;
  appNode: SgNode | null;
  /** `showRoutes`, `routerName`, `handleEvent`, `head`, `fetch`, `request`, `fire`, `routes`, `route` (without an app)... */
  member: string;
  argNodes: SgNode[];
}

const REGISTERS = new Set<string>([...METHODS, "all", "on", "use", "mount", "onError", "notFound", "basePath"]);

/**
 * Uses of an app's other members in `node`'s subtree: `app.head()` (which
 * registers nothing in Hono 3), `app.route(path)` without an app (a base path),
 * `app.showRoutes()`, `app.routerName`, `app.handleEvent(event)`, `app.fetch`,
 * `app.request()`, `app.fire()`.
 */
export function findAppUses(node: SgNode): AppUse[] {
  const out: AppUse[] = [];
  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    const name = member.field("property")?.text() ?? "";
    if (REGISTERS.has(name)) continue;
    const parent = member.parent();
    const call = parent?.is("call_expression") && parent.field("function")?.key() === member.key() ? parent : null;
    if (name === "route" && (!call || !isBareRoute(call, name))) continue;
    const receiver = receiverOf(member.field("object"));
    if (!receiver) continue;
    out.push({ node: member, callNode: call, appNode: receiver.appNode, member: name, argNodes: call ? args(call) : [] });
  }
  return out;
}
