import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf as apiOfIn, args, isFunction, langOf, paramsOf, paramTypeOf, requiredModule, unwrap, usesOf, type ApiRef } from "./bindings.ts";
import { joinPath } from "./paths.ts";
import { exportedValue, moduleOf, objectMember, parameterOf, requiredValue, resolveValue, stringOf, valueOf } from "./values.ts";

export const isExpressModule = (module: string) => module === "express";
export const apiOf = (node: SgNode | null | undefined): ApiRef | null => apiOfIn(node, isExpressModule);
export const isApi = (node: SgNode | null | undefined, ...names: string[]) => {
  const api = apiOf(node);
  return !!api && names.includes(api.name);
};

/** The HTTP methods Express 4 gives apps, routers and routes a method for (Node's `http.METHODS`), besides `all`. */
export const METHODS = [
  "get", "post", "put", "delete", "patch", "options", "head",
  "acl", "bind", "checkout", "connect", "copy", "link", "lock", "m-search", "merge", "mkactivity", "mkcalendar",
  "mkcol", "move", "notify", "propfind", "proppatch", "purge", "query", "rebind", "report", "search", "source",
  "subscribe", "trace", "unbind", "unlink", "unlock", "unsubscribe",
] as const;
/** `app.del()`: Express 4's deprecated name for `app.delete()`. */
const ALIASES: Record<string, string> = { del: "delete" };
const ROUTE_METHODS = new Set<string>([...METHODS, "all", ...Object.keys(ALIASES)]);
/** App and router methods that return the app or router itself, so a chain keeps registering on it. */
const SAME_APP = new Set<string>([...ROUTE_METHODS, "use", "param", "set", "enable", "disable", "engine"]);
const SETTINGS = new Set(["set", "get", "enable", "disable", "enabled", "disabled", "engine"]);

/** An `express()` app or a `Router()`. */
export interface App {
  /** The `express()` or `Router()` call: the app's identity in every other record. */
  node: SgNode;
  kind: "app" | "router";
  /** The name it is declared with (`const app = express()`), or null. */
  nameNode: SgNode | null;
  /** How its module exports it: `"default"` (`module.exports = app`, `export default app`), the export name, or null. */
  exportName: string | null;
  /** A router's options object (`{ mergeParams: true }`), or null. */
  optionsNode: SgNode | null;
}

/** Where a call on an app lands. */
interface Receiver {
  /** The app's `express()`/`Router()` call, or null when it is a parameter typed as one. */
  appNode: SgNode | null;
  /** Set when the receiver is `app.route(path)`: that call. */
  routeNode: SgNode | null;
}

/** A route: `app.get(path, ...handlers)`, `router.all(...)`, `app.route(path).get(...handlers)`. */
export interface Route {
  node: SgNode;
  /** The app's or router's call, or null when the receiver is a parameter typed as one. */
  appNode: SgNode | null;
  /** Upper-case method: `"GET"`, `"ALL"`, `"M-SEARCH"`. `app.del()` is `"DELETE"`. */
  method: string;
  /** The method as written (`del`, `get`). */
  methodName: string;
  /** The paths it registers, as written (an array path gives several); null when one is not static or a RegExp. */
  paths: string[] | null;
  /** The path argument (on the `route()` call for `app.route(path).get()`). */
  pathNode: SgNode | null;
  /** The `app.route(path)` call the method is chained on, or null. */
  routeNode: SgNode | null;
  /** Every handler argument, flattened from arrays, in order. */
  handlerNodes: SgNode[];
  /** The last handler, or null. */
  handlerNode: SgNode | null;
  /** The handlers before the last: route-level middleware. */
  middlewareNodes: SgNode[];
}

/** `app.use([path], ...fns)`, for the functions it adds (mounted apps and routers are `Mount`s). */
export interface Middleware {
  node: SgNode;
  appNode: SgNode | null;
  /** The path it applies to (`"/"` when none), null when not static. */
  path: string | null;
  pathNode: SgNode | null;
  /** The middleware functions, flattened from arrays, without mounted apps and routers. */
  handlerNodes: SgNode[];
}

/** `app.use(path, router)`: an app or router mounted on another. */
export interface Mount {
  /** The `use()` call. */
  node: SgNode;
  appNode: SgNode | null;
  path: string | null;
  pathNode: SgNode | null;
  /** The mounted argument. */
  targetNode: SgNode;
  /** The mounted app's or router's call, in any workspace file. */
  subAppNode: SgNode;
}

/** `app.param(name, fn)`. */
export interface Param {
  node: SgNode;
  appNode: SgNode | null;
  /** The names it handles, without a leading `:`; null when not static. Null too for the deprecated `param(fn)` form, which customizes `param()` itself. */
  names: string[] | null;
  nameNode: SgNode | null;
  /** Whether a name is written with a leading `:` (deprecated in Express 4). */
  colon: boolean;
  /** The callback. */
  handlerNode: SgNode | null;
}

/** A settings call: `app.set(name, value)`, `app.get(name)`, `enable`, `disable`, `enabled`, `disabled`, `engine(ext, fn)`. */
export interface Setting {
  node: SgNode;
  appNode: SgNode | null;
  method: "set" | "get" | "enable" | "disable" | "enabled" | "disabled" | "engine";
  /** The setting name (or engine extension), null when not static. */
  name: string | null;
  nameNode: SgNode | null;
  /** The value set (`set`) or engine function (`engine`), else null. */
  valueNode: SgNode | null;
}

/** One line of an app's route table: a route or middleware with its full path through every mount. */
export interface TableEntry {
  node: SgNode;
  kind: "route" | "middleware";
  /** `["GET"]` for a route, `[]` for middleware. */
  methods: string[];
  /** Full paths as the top app routes them; null when one piece is not static. Middleware paths are prefixes. */
  paths: string[] | null;
  handlerNodes: SgNode[];
  appNode: SgNode | null;
  /** The `use()` calls that bring it into the top app, outermost first. */
  mountNodes: SgNode[];
}

const inference = { on: false };
/** Set by the factory's `inferApps` option for the helper call that follows. */
export function setInferApps(on: boolean): void {
  inference.on = on;
}

/**
 * Whether a call on a receiver the model can't trace looks like an Express
 * registration: a path and a handler taking `(req, res)` for routes, a
 * handler, an Express API or a router for `use()`, a name and a four-parameter
 * callback for `param()`.
 */
function looksLikeRegistration(call: SgNode, method: string): boolean {
  const callArgs = args(call);
  const handlerLike = (arg: SgNode) => {
    const fn = handlerFunctionOf(arg);
    const n = fn ? paramsOf(fn).length : 0;
    return n >= 2 && n <= 4;
  };
  if (method === "param") return callArgs.length === 2 && stringOf(callArgs[0]) !== null && (handlerFunctionOf(callArgs[1]) ? paramsOf(handlerFunctionOf(callArgs[1])!).length === 4 : false);
  if (method === "use") {
    const rest = isPathArgument(callArgs[0]) ? callArgs.slice(1) : callArgs;
    // `x.use("/path", anything)`: a string path that starts with `/` is Express's shape, whatever the middleware is.
    if (rest.length > 0 && rest.length < callArgs.length && stringOf(callArgs[0])?.startsWith("/")) return true;
    return rest.length > 0 && rest.every((a) => handlerLike(a) || !!apiOf(unwrap(a)?.is("call_expression") ? unwrap(a)!.field("function") : a) || !!appNodeOf(a));
  }
  if (!ROUTE_METHODS.has(method) || callArgs.length < 2) return false;
  const path = unwrap(callArgs[0]);
  if (!isPathArgument(path) && !path?.is("template_string")) return false;
  // Express paths start with `/` (or are `*`); `cache.get("key", cb)` is not a route.
  const text = stringOf(path);
  if (text !== null && !text.startsWith("/") && text !== "*") return false;
  if (path?.is("template_string") && !/^`(\/|\$\{)/.test(path.text())) return false;
  // A callback whose first parameter is an error, with fewer than four parameters, is not a handler.
  const last = handlerFunctionOf(callArgs.at(-1)!);
  const first = last ? paramsOf(last)[0]?.text() : null;
  if (first && /^(err|error|e)$/.test(first) && paramsOf(last!).length < 4) return false;
  return handlerLike(callArgs.at(-1)!);
}

function handlerFunctionOf(arg: SgNode): SgNode | null {
  const value = unwrap(arg);
  if (isFunction(value)) return value;
  const resolved = value?.is("identifier") ? valueOf(value) : null;
  return isFunction(resolved) ? resolved : null;
}

function keyOf(node: SgNode): string {
  return `${node.getRoot().filename()}:${node.key()}`;
}

/** The app, router or `app.route()` an expression evaluates to, through chains, names and modules. */
export function receiverOf(expression: SgNode | null | undefined, depth = 0): Receiver | null {
  return resolveReceiver(expression, depth, new Map());
}

function resolveReceiver(expression: SgNode | null | undefined, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const node = unwrap(expression);
  if (!node || depth > 12) return null;
  const key = keyOf(node);
  if (receivers.has(key)) return receivers.get(key)!;
  receivers.set(key, null); // cycles
  const result = computeReceiver(node, depth, receivers);
  receivers.set(key, result);
  return result;
}

/** Whether a call (or `new`) creates an app or a router, and which. */
export function creationKind(node: SgNode): "app" | "router" | null {
  if (!node.is("call_expression") && !node.is("new_expression")) return null;
  const callee = node.field("function") ?? node.field("constructor");
  const api = apiOf(callee);
  if (api?.name === "express" && node.is("call_expression")) return "app";
  if (api?.name === "Router") return "router";
  return null;
}

function computeReceiver(node: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  if (creationKind(node)) return { appNode: node, routeNode: null };
  if (node.is("assignment_expression")) return resolveReceiver(node.field("right"), depth + 1, receivers);
  if (node.is("call_expression")) {
    const callee = node.field("function");
    if (callee?.is("identifier") && callee.text() === "require") {
      const required = requiredValue(node);
      return required ? resolveReceiver(required, depth + 1, receivers) : null;
    }
    if (callee?.is("identifier")) return returnedApp(callee, depth, receivers);
    if (!callee?.is("member_expression")) return null;
    const method = callee.field("property")?.text() ?? "";
    const inner = resolveReceiver(callee.field("object"), depth + 1, receivers);
    if (!inner) {
      const required = requiredValue(node);
      if (required) return resolveReceiver(required, depth + 1, receivers);
      // `util.createApp()`: a function another module exports, returning an app.
      const fn = exportedFunction(callee);
      return fn ? returnedFrom(fn, depth, receivers) : null;
    }
    if (inner.routeNode) return ROUTE_METHODS.has(method) ? inner : null;
    if (method === "route") return { appNode: inner.appNode, routeNode: node };
    if (method === "get" && args(node).length === 1) return null; // app.get(setting)
    return SAME_APP.has(method) ? inner : null;
  }
  if (node.is("identifier")) {
    const value = valueOf(node);
    if (value) return resolveReceiver(value, depth + 1, receivers);
    const param = parameterOf(node);
    const type = param && paramTypeOf(param);
    const named = type?.is("generic_type") ? type.field("name") : type;
    if (named && isApi(named, "Express", "Application", "Router", "IRouter")) return passedApp(param!, depth, receivers) ?? { appNode: null, routeNode: null };
    return param ? passedApp(param, depth, receivers) : null;
  }
  if (node.is("member_expression")) {
    const required = requiredValue(node);
    return required ? resolveReceiver(required, depth + 1, receivers) : null;
  }
  return null;
}

/** The function a callee stands for: a name, a member of a required module, or `require("./routes")` called where it is written. */
function calleeFunction(callee: SgNode | null | undefined): SgNode | null {
  const node = unwrap(callee);
  if (!node || !(node.is("identifier") || node.is("member_expression") || node.is("call_expression"))) return null;
  const target = node.is("call_expression") ? requiredValue(node) : resolveValue(node);
  return target && isFunction(target) ? target : null;
}

/** The calls of a function: in its own file, and in the files that import its module (`require("./routes")(app)`). */
function callSitesOf(fn: SgNode): SgNode[] {
  const key = keyOf(fn);
  const out: SgNode[] = [];
  const programs = [fn.getRoot().root()];
  try {
    for (const edge of symbols(langOf(fn)).importers.get(fn.getRoot().root()) ?? []) programs.push(edge.node);
  } catch {
    programs.length = 1;
  }
  for (const program of programs) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      const target = calleeFunction(call.field("function"));
      if (target && keyOf(target) === key) out.push(call);
    }
  }
  return out;
}

/** The app a parameter receives, when a call of its function passes one (`module.exports = (app) => { app.get(...) }`). */
function passedApp(param: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const fn = param.ancestors().find((ancestor) => isFunction(ancestor));
  if (!fn) return null;
  const index = paramsOf(fn).findIndex((candidate) => candidate.key() === param.key());
  if (index < 0) return null;
  for (const call of callSitesOf(fn)) {
    const found = resolveReceiver(args(call)[index], depth + 1, receivers);
    if (found?.appNode && !found.routeNode) return found;
  }
  return null;
}

/** The app a function returns, when the call's function resolves (`createApp()`). */
function returnedApp(callee: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const fn = valueOf(callee);
  return fn && isFunction(fn) ? returnedFrom(fn, depth, receivers) : null;
}

/** `mod.fn` where `mod` is a `require()` of a file that exports a function named `fn`. */
function exportedFunction(callee: SgNode): SgNode | null {
  const object = callee.field("object");
  const property = callee.field("property")?.text();
  if (!object?.is("identifier") || !property) return null;
  // valueOf follows the require() to what the module exports, often an object of functions.
  const value = valueOf(object);
  const module = value ? requiredModule(value) : null;
  const target = module ? moduleOf(callee, module) : null;
  const fn = target ? exportedValue(target, property) : value?.is("object") ? objectMember(value, property) : null;
  return fn && isFunction(fn) ? fn : null;
}

function returnedFrom(fn: SgNode, depth: number, receivers: Map<string, Receiver | null>): Receiver | null {
  const body = fn.field("body");
  if (!body) return null;
  if (!body.is("statement_block")) return resolveReceiver(body, depth + 1, receivers);
  for (const statement of body.findAll({ rule: { kind: "return_statement" } })) {
    if (statement.ancestors().find((a) => isFunction(a))?.key() !== fn.key()) continue;
    const found = resolveReceiver(statement.children().find((c) => c.isNamed() && !c.is("comment")), depth + 1, receivers);
    if (found && !found.routeNode) return found;
  }
  return null;
}

/** The app or router call an expression evaluates to (a name, a chain on it, a required module), or null. */
export function appNodeOf(node: SgNode | null | undefined): SgNode | null {
  const found = receiverOf(node);
  return found && !found.routeNode ? found.appNode : null;
}

function declaredName(call: SgNode): SgNode | null {
  let current = call;
  // `const app = express().use(...)`: the chain's head is the app.
  for (let parent = current.parent(); parent; parent = current.parent()) {
    if (parent.is("member_expression") && parent.field("object")?.key() === current.key() && parent.parent()?.is("call_expression")) {
      const method = parent.field("property")?.text() ?? "";
      if (!SAME_APP.has(method)) return null;
      current = parent.parent()!;
      continue;
    }
    break;
  }
  let parent = unwrapParent(current);
  // `var app = module.exports = express()`: the name at the end of an assignment chain.
  while (parent?.is("assignment_expression") && parent.field("right")?.key() === current.key() && !parent.field("left")?.is("identifier")) {
    current = parent;
    parent = unwrapParent(current);
  }
  if (parent?.is("variable_declarator") && parent.field("name")?.is("identifier")) return parent.field("name");
  if (parent?.is("assignment_expression") && parent.field("left")?.is("identifier")) return parent.field("left");
  return null;
}

function unwrapParent(node: SgNode): SgNode | null {
  let parent = node.parent();
  while (parent && (parent.is("parenthesized_expression") || parent.is("as_expression") || parent.is("satisfies_expression"))) parent = parent.parent();
  return parent;
}

/** How `call`'s module exports the app it creates, or null. */
function exportNameOf(call: SgNode, nameNode: SgNode | null): string | null {
  const program = call.getRoot().root();
  for (const name of ["default", ...exportNames(program)]) {
    const value = exportedValue(program, name);
    if (!value) continue;
    if (value.key() === call.key() || appNodeOf(value)?.key() === call.key()) return name;
    if (nameNode && value.is("identifier") && value.text() === nameNode.text()) return name;
  }
  return null;
}

/** Names a module exports, as written (`exports.x`, `module.exports = { x }`, `export const x`, `export { x }`). */
function exportNames(program: SgNode): string[] {
  const names = new Set<string>();
  for (const assignment of program.findAll({ rule: { kind: "assignment_expression" } })) {
    const left = assignment.field("left")?.text().replace(/\s+/g, "") ?? "";
    const match = /^(?:module\.)?exports\.([\w$]+)$/.exec(left);
    if (match) names.add(match[1]);
    if (left === "module.exports" && assignment.field("right")?.is("object")) {
      for (const prop of assignment.field("right")!.children()) {
        const key = prop.is("pair") ? prop.field("key")?.text() : prop.is("shorthand_property_identifier") ? prop.text() : null;
        if (key) names.add(key.replace(/^['"]|['"]$/g, ""));
      }
    }
  }
  for (const statement of program.children().filter((c) => c.is("export_statement"))) {
    for (const declarator of statement.findAll({ rule: { kind: "variable_declarator" } })) {
      const name = declarator.field("name");
      if (name?.is("identifier")) names.add(name.text());
    }
    for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) names.add((spec.field("alias") ?? spec.field("name"))!.text());
  }
  return [...names];
}

/** `express()` apps and `Router()`s, with their name, export and options. */
export function findApps(node: SgNode): App[] {
  const out: App[] = [];
  for (const call of node.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
    const kind = creationKind(call);
    if (!kind) continue;
    const nameNode = declaredName(call);
    out.push({
      node: call,
      kind,
      nameNode,
      exportName: exportNameOf(call, nameNode),
      optionsNode: kind === "router" ? (args(call)[0] ?? null) : null,
    });
  }
  return out;
}

/** The app or router an expression evaluates to (a name, a chain on it, a required or imported app), across files, or null. */
export function appOf(node: SgNode | null | undefined): App | null {
  const call = appNodeOf(node);
  if (!call) return null;
  return findApps(call).find((a) => a.node.key() === call.key()) ?? null;
}

/** Calls `receiver.method(...)` in `node`'s subtree whose receiver is an app, router or route. */
function appCalls(node: SgNode, methods: Set<string>): { call: SgNode; method: string; receiver: Receiver }[] {
  const out: { call: SgNode; method: string; receiver: Receiver }[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    let method: string | null = null;
    if (callee?.is("member_expression")) method = callee.field("property")?.text() ?? null;
    else if (callee?.is("subscript_expression")) method = stringOf(callee.field("index"));
    else continue;
    if (!method || !methods.has(method)) continue;
    const receiver = receiverOf(callee!.field("object")) ?? (inference.on && looksLikeRegistration(call, method) ? { appNode: null, routeNode: null } : null);
    if (receiver) out.push({ call, method, receiver });
  }
  // A chain's outer call is found first; order by where each method is named (source order).
  const at = (c: SgNode) => {
    const callee = c.field("function")!;
    return (callee.field("property") ?? callee.field("index") ?? callee).range().start.index;
  };
  return out.sort((a, b) => at(a.call) - at(b.call));
}

/** Arguments, with arrays flattened (Express flattens handler and path arrays). */
export function flatArgs(nodes: SgNode[]): SgNode[] {
  return nodes.flatMap((n) => {
    const value = unwrap(n);
    return value?.is("array") ? flatArgs(value.children().filter((c) => c.isNamed() && !c.is("comment"))) : [n];
  });
}

/** The paths a path argument registers, as written; null when one is not a static string. */
export function pathsOf(node: SgNode | null | undefined): string[] | null {
  const value = unwrap(node);
  if (!value) return null;
  if (value.is("array")) {
    const out: string[] = [];
    for (const item of value.children().filter((c) => c.isNamed() && !c.is("comment"))) {
      const paths = pathsOf(item);
      if (!paths) return null;
      out.push(...paths);
    }
    return out;
  }
  const text = stringOf(value);
  return text === null ? null : [text];
}

/** Whether an argument is a path (a string, a RegExp, an array of them) rather than a handler. */
export function isPathArgument(node: SgNode | null | undefined): boolean {
  const value = unwrap(node);
  if (!value) return false;
  if (value.is("string") || value.is("template_string") || value.is("regex")) return true;
  if (value.is("array")) return value.children().some((c) => isPathArgument(c));
  if (value.is("identifier")) {
    const v = valueOf(value);
    return !!v && (v.is("string") || v.is("template_string") || v.is("regex") || (v.is("array") && isPathArgument(v)));
  }
  if (value.is("binary_expression")) return value.children().some((c) => c.is("string") || c.is("template_string"));
  return false;
}

/** Routes: `get`...`unsubscribe`, `all` and the deprecated `del` on apps, routers and `route(path)`, with their method, paths and handlers. */
export function findRoutes(node: SgNode): Route[] {
  const out: Route[] = [];
  for (const { call, method, receiver } of appCalls(node, ROUTE_METHODS)) {
    const callArgs = args(call);
    let pathNode: SgNode | null;
    let handlers: SgNode[];
    if (receiver.routeNode) {
      pathNode = args(receiver.routeNode)[0] ?? null;
      handlers = flatArgs(callArgs);
    } else {
      // app.get(name) with one argument reads a setting.
      if (method === "get" && callArgs.length === 1 && receiver.appNode && creationKind(receiver.appNode) === "app") continue;
      pathNode = callArgs[0] ?? null;
      handlers = flatArgs(callArgs.slice(1));
    }
    out.push({
      node: call,
      appNode: receiver.appNode,
      method: (ALIASES[method] ?? method).toUpperCase(),
      methodName: method,
      paths: pathsOf(pathNode),
      pathNode,
      routeNode: receiver.routeNode,
      handlerNodes: handlers,
      handlerNode: handlers.at(-1) ?? null,
      middlewareNodes: handlers.slice(0, -1),
    });
  }
  return out;
}

/** Splits a `use()` call's arguments into its path and the rest. */
function useArgs(call: SgNode): { pathNode: SgNode | null; rest: SgNode[] } {
  const callArgs = args(call);
  if (callArgs.length > 1 && isPathArgument(callArgs[0])) return { pathNode: callArgs[0], rest: flatArgs(callArgs.slice(1)) };
  const flat = flatArgs(callArgs);
  if (flat.length > 1 && isPathArgument(flat[0])) return { pathNode: flat[0], rest: flat.slice(1) };
  // `app.use(config.prefix, router)`: a first value we can't read, before a router, is taken as its path.
  const first = unwrap(callArgs[0]);
  const unknown = first && (first.is("identifier") || first.is("member_expression")) && !valueOf(first) && !requiredValue(first) && !appNodeOf(first);
  if (callArgs.length > 1 && unknown && callArgs.slice(1).some((a) => appNodeOf(a))) return { pathNode: callArgs[0], rest: flatArgs(callArgs.slice(1)) };
  return { pathNode: null, rest: flat };
}

function usePath(pathNode: SgNode | null): string | null {
  if (!pathNode) return "/";
  const paths = pathsOf(pathNode);
  return paths?.length === 1 ? paths[0] : null;
}

/** `use()` calls, with their path (`"/"` when none) and the middleware functions they add. */
export function findMiddleware(node: SgNode): Middleware[] {
  const out: Middleware[] = [];
  for (const { call, receiver } of appCalls(node, new Set(["use"]))) {
    if (receiver.routeNode) continue;
    const { pathNode, rest } = useArgs(call);
    const handlers = rest.filter((arg) => !appNodeOf(arg));
    if (!handlers.length) continue;
    out.push({ node: call, appNode: receiver.appNode, path: usePath(pathNode), pathNode, handlerNodes: handlers });
  }
  return out;
}

/** Apps and routers mounted with `use()`, resolved across files. */
export function findMounts(node: SgNode): Mount[] {
  const out: Mount[] = [];
  for (const { call, receiver } of appCalls(node, new Set(["use"]))) {
    if (receiver.routeNode) continue;
    const { pathNode, rest } = useArgs(call);
    for (const arg of rest) {
      const sub = appNodeOf(arg);
      if (sub) out.push({ node: call, appNode: receiver.appNode, path: usePath(pathNode), pathNode, targetNode: arg, subAppNode: sub });
    }
  }
  return out;
}

/** `param()` calls. */
export function findParams(node: SgNode): Param[] {
  const out: Param[] = [];
  for (const { call, receiver } of appCalls(node, new Set(["param"]))) {
    if (receiver.routeNode) continue;
    const [first, second] = args(call);
    if (first && !second) {
      out.push({ node: call, appNode: receiver.appNode, names: null, nameNode: null, colon: false, handlerNode: first });
      continue;
    }
    const names = pathsOf(first);
    out.push({
      node: call,
      appNode: receiver.appNode,
      names: names?.map((n) => n.replace(/^:/, "")) ?? null,
      nameNode: first ?? null,
      colon: !!names?.some((n) => n.startsWith(":")),
      handlerNode: second ?? null,
    });
  }
  return out;
}

/** Settings calls on apps: `set`, `get(name)`, `enable`, `disable`, `enabled`, `disabled`, `engine`. */
export function findSettings(node: SgNode): Setting[] {
  const out: Setting[] = [];
  for (const { call, method, receiver } of appCalls(node, SETTINGS)) {
    if (receiver.routeNode) continue;
    const callArgs = args(call);
    if (method === "get" && callArgs.length !== 1) continue;
    if (receiver.appNode && creationKind(receiver.appNode) !== "app") continue;
    out.push({
      node: call,
      appNode: receiver.appNode,
      method: method as Setting["method"],
      name: stringOf(callArgs[0]),
      nameNode: callArgs[0] ?? null,
      valueNode: method === "set" || method === "engine" ? (callArgs[1] ?? null) : null,
    });
  }
  return out;
}

/** Nodes where `app` may be registered on: its own file and the files that use its name (it may be passed or required elsewhere). */
function filesOf(app: SgNode, entered: Map<string, SgNode>): SgNode[] {
  const programs = new Map<string, SgNode>();
  const own = app.getRoot().root();
  programs.set(own.getRoot().filename(), own);
  const nameNode = declaredName(app);
  for (const use of nameNode ? usesOf(nameNode) : []) {
    const program = use.getRoot().root();
    programs.set(program.getRoot().filename(), program);
    const call = use.parent()?.is("arguments") ? use.parent()!.parent() : null;
    const fn = call ? calleeFunction(call.field("function")) : null;
    if (!fn || !call) continue;
    const target = fn.getRoot().root();
    programs.set(target.getRoot().filename(), target);
    entered.set(target.getRoot().filename(), call);
  }
  return [...programs.values()];
}

/** Every route and middleware an app or router serves, through its mounted routers in any file, with full paths. */
export function routeTable(app: App | SgNode): TableEntry[] {
  const appNode = "nameNode" in app ? app.node : app;
  return tableOf(appNode, [], ["/"], new Set());
}

function tableOf(appNode: SgNode, mounts: SgNode[], prefixes: (string | null)[], seen: Set<string>): TableEntry[] {
  // `seen` holds the mounts above this one, so a cycle stops but a router mounted twice is listed twice.
  const key = keyOf(appNode);
  if (seen.has(key)) return [];
  seen = new Set([...seen, key]);
  const mine = (n: { appNode: SgNode | null }) => n.appNode?.key() === appNode.key() && n.appNode.getRoot().filename() === appNode.getRoot().filename();
  const join = (paths: string[] | null) => (paths && prefixes.every((p) => p !== null) ? paths.map((p) => joinPath(...(prefixes as string[]), p)) : null);
  const rows: { at: SgNode; entries: TableEntry[] }[] = [];
  /** Calls handing this app to another file, for registration order. */
  const entered = new Map<string, SgNode>();
  for (const program of filesOf(appNode, entered)) {
    for (const route of findRoutes(program).filter(mine)) {
      rows.push({ at: route.node, entries: [{ node: route.node, kind: "route", methods: [route.method], paths: join(route.paths), handlerNodes: route.handlerNodes, appNode, mountNodes: mounts }] });
    }
    for (const mw of findMiddleware(program).filter(mine)) {
      rows.push({ at: mw.node, entries: [{ node: mw.node, kind: "middleware", methods: [], paths: join(mw.path === null ? null : [mw.path]), handlerNodes: mw.handlerNodes, appNode, mountNodes: mounts }] });
    }
    for (const mount of findMounts(program).filter(mine)) {
      rows.push({ at: mount.node, entries: tableOf(mount.subAppNode, [...mounts, mount.node], [...prefixes, mount.path], seen) });
    }
  }
  // Registration order: Express matches in the order calls run (source order within a file).
  const own = appNode.getRoot().filename();
  const place = (node: SgNode): [number, number, number] => {
    const file = node.getRoot().filename();
    if (file === own) return [0, node.range().start.index, 0];
    const call = entered.get(file);
    return call && call.getRoot().filename() === own ? [0, call.range().start.index, node.range().start.index + 1] : [1, 0, node.range().start.index];
  };
  rows.sort((a, b) => {
    const pa = place(a.at);
    const pb = place(b.at);
    if (pa[0] !== pb[0]) return pa[0] - pb[0];
    if (pa[0] === 1) {
      const fa = a.at.getRoot().filename();
      const fb = b.at.getRoot().filename();
      if (fa !== fb) return fa < fb ? -1 : 1;
    }
    return pa[1] - pb[1] || pa[2] - pb[2];
  });
  return rows.flatMap((r) => r.entries);
}
