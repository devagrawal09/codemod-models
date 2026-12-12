// Routers and what is mounted on them. A router is a `Router::new()` (or
// `default()`), a `Router` parameter, or a call to a function returning one;
// its calls are the method calls chained on it, through `let` bindings and
// reassignments (`app = app.route(...)`) in the same function.
import type { SgNode } from "codemod/ast-grep";
import { HTTP_METHODS } from "./api.ts";
import { apiOf, itemOf, typeBase } from "./bindings.ts";
import { joinPaths, paramsOf, type PathParam } from "./paths.ts";
import { argsOf, bindingName, callOn, enclosingFunction, keyOf, methodCall, parameterOf, returnedValues, stringValue, uniqueNodes, unwrap } from "./syntax.ts";

const ROUTER_METHODS = new Set(["route", "route_service", "nest", "nest_service", "merge", "layer", "route_layer", "fallback", "fallback_service", "method_not_allowed_fallback", "with_state", "without_v07_checks"]);
const METHOD_ROUTER_METHODS = new Set([
  ...HTTP_METHODS,
  ...HTTP_METHODS.map((m) => `${m}_service`),
  "on",
  "on_service",
  "fallback",
  "fallback_service",
  "layer",
  "route_layer",
  "with_state",
  "merge",
  "handle_error",
]);
const METHOD_ROUTER_FNS = new Set([...HTTP_METHODS, ...HTTP_METHODS.map((m) => `${m}_service`), "on", "on_service", "any", "any_service"].map((m) => `axum::routing::${m}`));

/** A router: where it starts and the calls made on it. */
export interface Router {
  /** Where it starts: the `Router::new()` call, the parameter, or the call returning it. */
  node: SgNode;
  kind: "new" | "parameter" | "call";
  /** The `let` name it is bound to, if any. */
  name: string | null;
  /** The function returning it, for a `call` router (across modules). */
  fnNode: SgNode | null;
  /** The router methods called on it, in order. */
  calls: SgNode[];
}

/** A value's binding in its function: the latest `let` or assignment to `name` before `at`. */
function localValue(name: string, at: SgNode): SgNode | null {
  const fn = enclosingFunction(at);
  const body = fn?.field("body");
  if (!body) return null;
  const before = at.range().start.index;
  let best: { index: number; value: SgNode } | null = null;
  for (const decl of body.findAll({ rule: { any: [{ kind: "let_declaration" }, { kind: "assignment_expression" }] } })) {
    if (enclosingFunction(decl)?.range().start.index !== fn!.range().start.index) continue;
    const index = decl.range().start.index;
    if (index >= before) continue;
    const target = decl.is("let_declaration") ? bindingName(decl.field("pattern")) : decl.field("left")?.is("identifier") ? decl.field("left")!.text() : null;
    const value = decl.field(decl.is("let_declaration") ? "value" : "right");
    // `app = app.route(..)` inside its own value is not the binding of `app` there.
    if (target === name && value && !(value.range().start.index <= before && before < value.range().end.index) && (!best || index > best.index)) best = { index, value };
  }
  return best?.value ?? null;
}

const isRouterType = (type: SgNode | null | undefined) => apiOf(typeBase(type)) === "axum::Router";

/** The function a call calls, when its path names a `fn` the analysis can reach. */
export function calledFn(call: SgNode): SgNode | null {
  let fn = call.field("function");
  if (fn?.is("generic_function")) fn = fn.field("function");
  if (!fn || !(fn.is("identifier") || fn.is("scoped_identifier"))) return null;
  return itemOf(fn, ["function_item"]);
}

type Origin = { origin: SgNode; kind: Router["kind"]; fnNode: SgNode | null };

/** Where the router an expression evaluates to starts, or null when it is not a router. */
export function routerOrigin(expr: SgNode): Origin | null {
  return resolveOrigin(expr, new Map());
}

function resolveOrigin(expr: SgNode, origins: Map<string, Origin | null>): Origin | null {
  const key = keyOf(expr);
  if (origins.has(key)) return origins.get(key)!;
  origins.set(key, null);
  const result = computeOrigin(unwrap(expr), origins);
  origins.set(key, result);
  return result;
}

function computeOrigin(expr: SgNode, origins: Map<string, Origin | null>): Origin | null {
  const mc = methodCall(expr);
  if (mc) return ROUTER_METHODS.has(mc.name) ? resolveOrigin(mc.receiver, origins) : null;
  if (expr.is("call_expression")) {
    let fn = expr.field("function");
    if (fn?.is("generic_function")) fn = fn.field("function");
    if (fn?.is("scoped_identifier")) {
      const name = fn.field("name")?.text();
      if ((name === "new" || name === "default") && apiOf(fn.field("path")) === "axum::Router") return { origin: expr, kind: "new", fnNode: null };
    }
    const def = calledFn(expr);
    if (def && isRouterType(def.field("return_type"))) return { origin: expr, kind: "call", fnNode: def };
    return null;
  }
  if (expr.is("identifier")) {
    const value = localValue(expr.text(), expr);
    if (value) return resolveOrigin(value, origins);
    const param = parameterOf(expr.text(), expr);
    if (param && isRouterType(param.field("type"))) return { origin: param, kind: "parameter", fnNode: null };
  }
  return null;
}

/** Every router method call in a file whose receiver is a router. */
function routerCalls(node: SgNode): SgNode[] {
  const origins = new Map<string, Origin | null>();
  return node.getRoot().root()
    .findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "field_expression" } } })
    .filter((call) => {
      const mc = methodCall(call);
      return mc && ROUTER_METHODS.has(mc.name) && resolveOrigin(mc.receiver, origins);
    });
}

/** Routers started in a file (`Router::new()`, `Router` parameters, calls to router functions), with their calls. */
export function findRouters(node: SgNode): Router[] {
  const root = node.getRoot().root();
  const byOrigin = new Map<string, Router>();
  const add = (o: Origin) => {
    const key = keyOf(o.origin);
    if (!byOrigin.has(key)) byOrigin.set(key, { node: o.origin, kind: o.kind, name: null, fnNode: o.fnNode, calls: [] });
    return byOrigin.get(key)!;
  };
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const o = computeOriginShallow(call);
    if (o) add(o);
  }
  for (const call of routerCalls(root)) {
    const o = routerOrigin(methodCall(call)!.receiver)!;
    add(o).calls.push(call);
  }
  for (const router of byOrigin.values()) {
    // A chain's calls all start where it starts: the one ending first came first.
    router.calls = uniqueNodes(router.calls).sort((a, b) => a.range().end.index - b.range().end.index);
    let top = router.node;
    for (let next = callOn(top); next && ROUTER_METHODS.has(next.name); next = callOn(top)) top = next.call;
    const decl = top.parent();
    if (decl?.is("let_declaration")) router.name = bindingName(decl.field("pattern"));
  }
  return [...byOrigin.values()].filter((r) => within(r.node, node));
}

function computeOriginShallow(call: SgNode): Origin | null {
  let fn = call.field("function");
  if (fn?.is("generic_function")) fn = fn.field("function");
  if (!fn?.is("scoped_identifier")) return null;
  const name = fn.field("name")?.text();
  if ((name === "new" || name === "default") && apiOf(fn.field("path")) === "axum::Router") return { origin: call, kind: "new", fnNode: null };
  return null;
}

function within(node: SgNode, scope: SgNode): boolean {
  const n = node.range();
  const s = scope.range();
  return n.start.index >= s.start.index && n.end.index <= s.end.index;
}

/** The router an expression evaluates to, with its calls, across files; null when it is not one. */
export function routerOf(expr: SgNode): Router | null {
  const o = routerOrigin(expr);
  if (!o) return null;
  const found = findRouters(o.origin.getRoot().root()).find((r) => keyOf(r.node) === keyOf(o.origin));
  return found ?? { node: o.origin, kind: o.kind, name: null, fnNode: o.fnNode, calls: [] };
}

/** The routers a router-returning function returns (each branch). */
export function routersReturnedBy(fn: SgNode): Router[] {
  return returnedValues(fn).flatMap((v) => {
    const r = routerOf(v);
    return r ? [r] : [];
  });
}

/** A path argument: its value and where its text is (a literal, or a `const`'s). */
export interface PathArg {
  /** The argument. */
  pathNode: SgNode;
  /** The string literal holding the path: the argument, or the `const`/`static` it names. */
  pathLiteralNode: SgNode | null;
  /** The path, or null when it is built at run time. */
  path: string | null;
}

export function pathArg(arg: SgNode): PathArg {
  const value = unwrap(arg);
  const literal = stringValue(value) !== null ? value : constString(value);
  return { pathNode: arg, pathLiteralNode: literal, path: literal ? stringValue(literal) : null };
}

/** The string a `const`/`static` holds, for a name naming one. */
function constString(node: SgNode): SgNode | null {
  if (!(node.is("identifier") || node.is("scoped_identifier"))) return null;
  const item = itemOf(node, ["const_item", "static_item"]);
  const value = item?.field("value");
  return value && stringValue(value) !== null ? value : null;
}

/** What a method router sends each method to. */
export interface MethodRoute {
  /** The call adding it (`get(h)`, `.post(h)`, `on(filter, h)`). */
  node: SgNode;
  /** Upper-case methods; `ANY` for `any`. */
  methods: string[];
  /** The handler or service expression. */
  handlerNode: SgNode;
  service: boolean;
}

/** A method router (`get(h).post(h2)`). */
export interface MethodRouter {
  node: SgNode;
  routes: MethodRoute[];
  /** `.layer(...)` and `.route_layer(...)` calls on it. */
  layers: SgNode[];
  /** `.fallback(...)` handler. */
  fallbackNode: SgNode | null;
}

/** The method router an expression builds, through local bindings; null when it is not one. */
export function methodRouterOf(expr: SgNode): MethodRouter | null {
  const node = expr;
  const routes: MethodRoute[] = [];
  const layers: SgNode[] = [];
  let fallbackNode: SgNode | null = null;
  let e = unwrap(expr);
  for (let guard = 0; guard < 64; guard++) {
    const mc = methodCall(e);
    if (mc && METHOD_ROUTER_METHODS.has(mc.name)) {
      if (mc.name === "layer" || mc.name === "route_layer") layers.unshift(e);
      else if (mc.name === "fallback" || mc.name === "fallback_service") fallbackNode = mc.args[0] ?? null;
      else if (mc.name === "merge") {
        const other = mc.args[0] && methodRouterOf(mc.args[0]);
        if (other) routes.unshift(...other.routes);
      } else if (mc.name !== "with_state" && mc.name !== "handle_error") {
        const route = methodRoute(e, mc.name, mc.args);
        if (route) routes.unshift(route);
      }
      e = unwrap(mc.receiver);
      continue;
    }
    if (e.is("call_expression")) {
      let fn = e.field("function");
      if (fn?.is("generic_function")) fn = fn.field("function");
      const api = apiOf(fn);
      if (api && METHOD_ROUTER_FNS.has(api)) {
        const route = methodRoute(e, api.slice("axum::routing::".length), argsOf(e));
        if (route) routes.unshift(route);
        return { node, routes, layers, fallbackNode };
      }
      if (fn?.is("scoped_identifier") && fn.field("name")?.text() === "new" && apiOf(fn.field("path")) === "axum::routing::MethodRouter") {
        return { node, routes, layers, fallbackNode };
      }
      return null;
    }
    if (e.is("identifier")) {
      const value = localValue(e.text(), e);
      if (!value) return null;
      e = unwrap(value);
      continue;
    }
    return null;
  }
  return null;
}

function methodRoute(call: SgNode, name: string, args: SgNode[]): MethodRoute | null {
  const service = name.endsWith("_service");
  const base = service ? name.slice(0, -"_service".length) : name;
  if (base === "on") {
    const [filter, handler] = args;
    if (!filter || !handler) return null;
    const methods = filter
      .findAll({ rule: { kind: "scoped_identifier" } })
      .filter((s) => apiOf(s.field("path")) === "axum::routing::MethodFilter")
      .map((s) => s.field("name")!.text());
    return { node: call, methods: methods.length ? methods : ["?"], handlerNode: handler, service };
  }
  const handler = args[0];
  if (!handler) return null;
  return { node: call, methods: [base.toUpperCase()], handlerNode: handler, service };
}

/** A `.route()` or `.route_service()` call. */
export interface Route extends PathArg {
  node: SgNode;
  kind: "route" | "route_service";
  /** Where the router it is on starts. */
  routerNode: SgNode;
  params: PathParam[];
  /** Upper-case methods it serves: `ANY` for `any()` and for a service; none when the method router is out of reach. */
  methods: string[];
  /** The method router (null for a service, or a method router built elsewhere). */
  methodRouter: MethodRouter | null;
  /** The handler expressions, one per method route; the service for `route_service`. */
  handlerNodes: SgNode[];
}

const callsNamed = (node: SgNode, names: string[]) => routerCalls(node.getRoot().root()).filter((c) => names.includes(methodCall(c)!.name) && within(c, node));

/** Routes in `node` (a file, a function...), on any router. */
export function findRoutes(node: SgNode): Route[] {
  return callsNamed(node, ["route", "route_service"]).flatMap((call) => {
    const { name, args, receiver } = methodCall(call)!;
    const [pathNode, target] = args;
    if (!pathNode || !target) return [];
    const p = pathArg(pathNode);
    const methodRouter = name === "route" ? methodRouterOf(target) : null;
    return [
      {
        node: call,
        kind: name as Route["kind"],
        routerNode: routerOrigin(receiver)!.origin,
        ...p,
        params: p.path ? paramsOf(p.path) : [],
        methods: methodRouter ? [...new Set(methodRouter.routes.flatMap((r) => r.methods))] : name === "route_service" ? ["ANY"] : [],
        methodRouter,
        handlerNodes: methodRouter ? methodRouter.routes.map((r) => r.handlerNode) : [target],
      },
    ];
  });
}

/** A `.nest()` or `.nest_service()` call. */
export interface Nest extends PathArg {
  node: SgNode;
  kind: "nest" | "nest_service";
  routerNode: SgNode;
  /** The router or service nested. */
  targetNode: SgNode;
}

export function findNests(node: SgNode): Nest[] {
  return callsNamed(node, ["nest", "nest_service"]).flatMap((call) => {
    const { name, args, receiver } = methodCall(call)!;
    const [pathNode, targetNode] = args;
    if (!pathNode || !targetNode) return [];
    return [{ node: call, kind: name as Nest["kind"], routerNode: routerOrigin(receiver)!.origin, ...pathArg(pathNode), targetNode }];
  });
}

/** A `.merge()` call. */
export interface Merge {
  node: SgNode;
  routerNode: SgNode;
  targetNode: SgNode;
}

export function findMerges(node: SgNode): Merge[] {
  return callsNamed(node, ["merge"]).flatMap((call) => {
    const { args, receiver } = methodCall(call)!;
    return args[0] ? [{ node: call, routerNode: routerOrigin(receiver)!.origin, targetNode: args[0] }] : [];
  });
}

/** A router's `.fallback()`, `.fallback_service()` or `.method_not_allowed_fallback()`. */
export interface Fallback {
  node: SgNode;
  kind: "fallback" | "fallback_service" | "method_not_allowed_fallback";
  routerNode: SgNode;
  handlerNode: SgNode;
}

export function findFallbacks(node: SgNode): Fallback[] {
  return callsNamed(node, ["fallback", "fallback_service", "method_not_allowed_fallback"]).flatMap((call) => {
    const { name, args, receiver } = methodCall(call)!;
    return args[0] ? [{ node: call, kind: name as Fallback["kind"], routerNode: routerOrigin(receiver)!.origin, handlerNode: args[0] }] : [];
  });
}

/** A router's `.layer()` or `.route_layer()`. */
export interface Layer {
  node: SgNode;
  kind: "layer" | "route_layer";
  routerNode: SgNode;
  layerNode: SgNode;
}

export function findLayers(node: SgNode): Layer[] {
  return callsNamed(node, ["layer", "route_layer"]).flatMap((call) => {
    const { name, args, receiver } = methodCall(call)!;
    return args[0] ? [{ node: call, kind: name as Layer["kind"], routerNode: routerOrigin(receiver)!.origin, layerNode: args[0] }] : [];
  });
}

/** A router's `.with_state()`. */
export interface WithState {
  node: SgNode;
  routerNode: SgNode;
  stateNode: SgNode;
}

export function findWithState(node: SgNode): WithState[] {
  return callsNamed(node, ["with_state"]).flatMap((call) => {
    const { args, receiver } = methodCall(call)!;
    return args[0] ? [{ node: call, routerNode: routerOrigin(receiver)!.origin, stateNode: args[0] }] : [];
  });
}

/** One route a router serves, with the path prefixes of the nests it is under. */
export interface TableEntry {
  route: Route;
  /** The full path, or null when part of it is built at run time. */
  path: string | null;
  methods: string[];
  /** The nests it is under, outermost first. */
  nests: Nest[];
}

/** Every route a router serves, through `nest` and `merge` and router functions, across modules. */
export function routeTable(router: Router | SgNode): TableEntry[] {
  const start = "calls" in router ? router : routerOf(router);
  if (!start) return [];
  const out: TableEntry[] = [];
  const walk = (r: Router, prefix: string | null, nests: Nest[], seen: Set<string>) => {
    const key = keyOf(r.node);
    if (seen.has(key)) return;
    const next = new Set(seen).add(key);
    const sources: Router[] = r.kind === "call" && r.fnNode ? routersReturnedBy(r.fnNode) : [];
    for (const s of sources) walk(s, prefix, nests, next);
    for (const call of r.calls) {
      const name = methodCall(call)!.name;
      if (name === "route" || name === "route_service") {
        for (const route of findRoutes(call)) {
          if (keyOf(route.node) !== keyOf(call)) continue;
          out.push({ route, path: prefix === null || route.path === null ? null : joinPaths(prefix, route.path), methods: route.methods, nests });
        }
      } else if (name === "nest") {
        const nest = findNests(call).find((n) => keyOf(n.node) === keyOf(call));
        const inner = nest && routerOf(nest.targetNode);
        if (nest && inner) walk(inner, prefix === null || nest.path === null ? null : joinPaths(prefix, nest.path), [...nests, nest], next);
      } else if (name === "merge") {
        const inner = routerOf(methodCall(call)!.args[0]!);
        if (inner) walk(inner, prefix, nests, next);
      }
    }
  };
  walk(start, "", [], new Set());
  return out;
}

/** Whether a path node (a type) names Axum's `Router`. */
export function isRouterTypeNode(type: SgNode | null | undefined): boolean {
  return isRouterType(type);
}

/** Routers that call `without_v07_checks()`: they accept segments starting with `:` or `*` as text. */
export function findWithoutV07Checks(node: SgNode): { node: SgNode; routerNode: SgNode }[] {
  return callsNamed(node, ["without_v07_checks"]).map((call) => ({ node: call, routerNode: routerOrigin(methodCall(call)!.receiver)!.origin }));
}
