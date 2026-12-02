import type { SgNode } from "codemod/ast-grep";
import { args, isFunction, paramsOf, paramTypeOf, unquote, unwrap, usesOf } from "./bindings.ts";
import { findMiddleware, findParams, findRoutes, isApi } from "./app.ts";
import { numberOf, resolveValue, stringOf } from "./values.ts";

/** A function Express calls with a request and a response. */
export interface Handler {
  /** The function. */
  node: SgNode;
  /**
   * How Express calls it: `route` (a route's handlers), `middleware` (`use()`),
   * `error` (four parameters, called with an error first), `param`
   * (`app.param()`'s callback), or `typed` (not registered where the model
   * can see, but its parameters are typed with Express's `Request` and
   * `Response`).
   */
  kind: "route" | "middleware" | "error" | "param" | "typed";
  /** The `get`/`use`/`param` calls that register it, in the files searched. */
  registrationNodes: SgNode[];
  /** The parameter patterns, null when absent. */
  errNode: SgNode | null;
  reqNode: SgNode | null;
  resNode: SgNode | null;
  nextNode: SgNode | null;
  /** `app.param()` callbacks: the value and name parameters. */
  valueNode: SgNode | null;
}

/** A use of a handler's request: `req.params.id`, `req.query`, `req.get("host")`, `req.param("id")`. */
export interface RequestUse {
  /** The whole use: the member expression, or the call when it is called. */
  node: SgNode;
  /** The `req` identifier. */
  reqNode: SgNode;
  /** The member read: `params`, `query`, `body`, `get`, `param`, `acceptsCharset`... */
  member: string;
  /** For `req.params.id`, `req.query["q"]`, `req.body.x`, `req.cookies.sid`: the key, as written; numbers for `req.params[0]`. */
  key: string | number | null;
  /** The key's node (`id`, `"q"`, `0`), or null. */
  keyNode: SgNode | null;
  /** Whether the member is called (`req.get("x")`). */
  called: boolean;
  argNodes: SgNode[];
  /** Whether it is assigned to, deleted or updated (`req.query = {}`, `req.query.x = 1`, `delete req.query.x`, `req.query.n++`). */
  written: boolean;
}

/** A call through a handler's response: `res.json(x)`, `res.status(201).send(x)`, `res.redirect("/")`. */
export interface Response {
  /** The call that sends or sets something: the last call of a `res.status(...).json(...)` chain. */
  node: SgNode;
  /** The `res` identifier. */
  resNode: SgNode;
  /** The method of this call: `json`, `send`, `sendStatus`, `redirect`, `render`, `sendFile`, `sendfile`, `end`, `status`, `location`, `cookie`, `clearCookie`, `set`... */
  method: string;
  argNodes: SgNode[];
  /** The status set by this call or a `status()` earlier in its chain, a two-argument form, or `sendStatus`: the number, null when not static or none. */
  status: number | null;
  statusNode: SgNode | null;
  /**
   * A form Express 4 deprecates, as `res.json`, `res.jsonp` and `res.send`
   * read their arguments: `"body, status"` (`res.json(obj, 201)`),
   * `"status, body"` (`res.json(201, obj)`), `"status"` (`res.send(404)`),
   * `"url, status"` (`res.redirect("/", 301)`), `"unknown"` (two arguments
   * whose types aren't static), or null.
   */
  legacyForm: "body, status" | "status, body" | "status" | "url, status" | "unknown" | null;
  /** The body (or redirect URL) argument as Express reads it, or null. */
  bodyNode: SgNode | null;
}

const RESPONSE_SENDS = new Set([
  "json", "jsonp", "send", "sendStatus", "sendFile", "sendfile", "download", "redirect", "render", "end", "format",
]);

function handlerParams(fn: SgNode, kind: Handler["kind"]): Pick<Handler, "errNode" | "reqNode" | "resNode" | "nextNode" | "valueNode"> {
  const p = paramsOf(fn);
  if (kind === "error") return { errNode: p[0] ?? null, reqNode: p[1] ?? null, resNode: p[2] ?? null, nextNode: p[3] ?? null, valueNode: null };
  return { errNode: null, reqNode: p[0] ?? null, resNode: p[1] ?? null, nextNode: p[2] ?? null, valueNode: kind === "param" ? (p[3] ?? null) : null };
}

/** The function a handler argument evaluates to, in any workspace file, or null. */
export function handlerFunction(arg: SgNode): SgNode | null {
  const value = unwrap(arg);
  if (isFunction(value)) return value;
  const resolved = resolveValue(value);
  return isFunction(resolved) ? resolved : null;
}

const fnKey = (fn: SgNode) => `${fn.getRoot().filename()}:${fn.key()}`;

/**
 * Functions Express calls with a request and response: route handlers,
 * middleware, error handlers and `param()` callbacks registered in `node`'s
 * subtree (their functions may be in other files: `router.get("/", users.list)`),
 * and functions in `node` whose parameters are typed `Request`/`Response` from express.
 */
export function findHandlers(node: SgNode): Handler[] {
  const found = new Map<string, Handler>();
  const add = (arg: SgNode, kind: Handler["kind"], registration: SgNode) => {
    const fn = handlerFunction(arg);
    if (!fn) return;
    const actual = kind !== "param" && paramsOf(fn).length === 4 ? "error" : kind;
    const key = fnKey(fn);
    const existing = found.get(key);
    if (existing) {
      if (!existing.registrationNodes.some((r) => r.key() === registration.key())) existing.registrationNodes.push(registration);
      return;
    }
    found.set(key, { node: fn, kind: actual, registrationNodes: [registration], ...handlerParams(fn, actual) });
  };
  for (const route of findRoutes(node)) for (const h of route.handlerNodes) add(h, "route", route.node);
  for (const mw of findMiddleware(node)) for (const h of mw.handlerNodes) add(h, "middleware", mw.node);
  for (const param of findParams(node)) if (param.names && param.handlerNode) add(param.handlerNode, "param", param.node);
  for (const fn of node.findAll({ rule: { any: [...["arrow_function", "function_expression", "function_declaration", "method_definition"].map((kind) => ({ kind }))] } })) {
    if (found.has(fnKey(fn))) continue;
    const typed = typedKind(fn);
    if (typed) found.set(fnKey(fn), { node: fn, kind: "typed", registrationNodes: [], ...handlerParams(fn, typed) });
  }
  // Source order, so callers see handlers as they read the file.
  const at = (h: Handler) => (h.registrationNodes[0] ?? h.node).range().start.index;
  return [...found.values()].sort((a, b) => at(a) - at(b));
}

/** Whether a function's parameters are typed with Express's `Request` and `Response` (`ErrorRequestHandler`'s order when an error comes first). */
function typedKind(fn: SgNode): "route" | "error" | null {
  const params = paramsOf(fn);
  const typeName = (p: SgNode | undefined) => {
    const type = p && paramTypeOf(p);
    const named = type?.is("generic_type") ? type.field("name") : type;
    if (!named) return null;
    return isApi(named, "Request", "Response", "NextFunction") ? (named.is("nested_type_identifier") ? named.field("name")!.text() : named.text()) : null;
  };
  if (typeName(params[0]) === "Request" && typeName(params[1]) === "Response") return "route";
  if (params.length === 4 && typeName(params[1]) === "Request" && typeName(params[2]) === "Response") return "error";
  // A function typed RequestHandler: (const h: RequestHandler = (req, res) => ...)
  const declarator = fn.parent()?.is("variable_declarator") ? fn.parent() : null;
  const annotation = declarator?.field("type")?.children().find((c) => c.isNamed());
  const named = annotation?.is("generic_type") ? annotation.field("name") : annotation;
  if (named && isApi(named, "RequestHandler", "Handler")) return "route";
  if (named && isApi(named, "ErrorRequestHandler")) return "error";
  return null;
}

/**
 * A function as a handler of `kind`, without looking for where it is
 * registered: for a workflow that found the registration in an earlier step.
 */
export function asHandler(fn: SgNode, kind: "route" | "middleware" | "error" | "param"): Handler {
  return { node: fn, kind, registrationNodes: [], ...handlerParams(fn, kind) };
}

/** The handler a function is (registered in `scope`, default the function's own file), or null. */
export function handlerOf(fn: SgNode, scope: SgNode = fn.getRoot().root()): Handler | null {
  return findHandlers(scope).find((h) => fnKey(h.node) === fnKey(fn)) ?? null;
}

/** The innermost handler around `node`, among those `findHandlers(scope)` finds, or null. */
export function contextOf(node: SgNode, scope: SgNode = node.getRoot().root()): Handler | null {
  const handlers = new Map(findHandlers(scope).map((h) => [fnKey(h.node), h]));
  for (const ancestor of node.ancestors()) {
    if (!isFunction(ancestor)) continue;
    const handler = handlers.get(fnKey(ancestor));
    if (handler) return handler;
  }
  return null;
}

/** Uses of a parameter, by the analysis, else by name inside the function (a parameter can't be reached from outside it). */
function paramUses(fn: SgNode, pattern: SgNode | null): SgNode[] {
  if (!pattern?.is("identifier")) return [];
  const found = usesOf(pattern);
  if (found.length) return found;
  const body = fn.field("body");
  return (body?.findAll({ rule: { kind: "identifier", regex: `^${pattern.text().replace(/\$/g, "\\$")}$` } }) ?? []).filter((id) => {
    // Not a shadowing parameter of a nested function.
    const inner = id.ancestors().find((a) => isFunction(a));
    return !inner || inner.key() === fn.key() || !paramsOf(inner).some((p) => p.text() === pattern.text());
  });
}

const KEYED = new Set(["params", "query", "body", "cookies", "signedCookies", "headers"]);

/** Uses of a handler's request object. */
export function findRequestUses(handler: Handler): RequestUse[] {
  const out: RequestUse[] = [];
  for (const id of paramUses(handler.node, handler.reqNode)) {
    const member = id.parent();
    if (!member?.is("member_expression") || member.field("object")?.key() !== id.key()) continue;
    const name = member.field("property")?.text();
    if (!name) continue;
    const outer = member.parent();
    const called = !!outer?.is("call_expression") && outer.field("function")?.key() === member.key();
    let key: string | number | null = null;
    let keyNode: SgNode | null = null;
    let whole: SgNode = called ? outer! : member;
    if (KEYED.has(name) && !called) {
      if (outer?.is("member_expression") && outer.field("object")?.key() === member.key()) {
        keyNode = outer.field("property");
        key = keyNode?.text() ?? null;
        whole = outer;
      } else if (outer?.is("subscript_expression") && outer.field("object")?.key() === member.key()) {
        keyNode = outer.field("index");
        const num = numberOf(keyNode);
        key = num ?? stringOf(keyNode) ?? null;
        whole = outer;
      }
    }
    const parent = whole.parent();
    const written =
      (!!parent?.is("assignment_expression") && parent.field("left")?.key() === whole.key()) ||
      (!!parent?.is("augmented_assignment_expression") && parent.field("left")?.key() === whole.key()) ||
      (!!parent?.is("assignment_expression") && parent.field("left")?.key() === member.key()) ||
      (!!parent?.is("unary_expression") && parent.field("operator")?.text() === "delete") ||
      (!!parent?.is("update_expression"));
    out.push({ node: whole, reqNode: id, member: name, key, keyNode, called, argNodes: called ? args(outer!) : [], written });
  }
  return out;
}

/** Calls through a handler's response, with their status and Express 4's deprecated argument orders read. */
export function findResponses(handler: Handler): Response[] {
  const out: Response[] = [];
  for (const id of paramUses(handler.node, handler.resNode)) {
    // Walk the chain: res.status(201).set(...).json(...)
    let status: number | null = null;
    let statusNode: SgNode | null = null;
    let current: SgNode = id;
    for (;;) {
      const member = current.parent();
      if (!member?.is("member_expression") || member.field("object")?.key() !== current.key()) break;
      const call = member.parent();
      if (!call?.is("call_expression") || call.field("function")?.key() !== member.key()) break;
      const method = member.field("property")?.text() ?? "";
      const callArgs = args(call);
      if (method === "status" || method === "sendStatus") {
        statusNode = callArgs[0] ?? null;
        status = numberOf(statusNode);
      }
      const read = readLegacy(method, callArgs);
      out.push({
        node: call,
        resNode: id,
        method,
        argNodes: callArgs,
        status: read.statusNode ? numberOf(read.statusNode) : status,
        statusNode: read.statusNode ?? statusNode,
        legacyForm: read.form,
        bodyNode: read.bodyNode,
      });
      current = call;
    }
  }
  return out;
}

/** Whether a node is a number by its syntax (a numeric literal, a const bound to one, unary minus), a string or template, or neither. */
function typeOfArg(node: SgNode | undefined): "number" | "string" | "other" | "unknown" {
  const value = unwrap(node);
  if (!value) return "unknown";
  if (numberOf(value) !== null) return "number";
  if (value.is("string") || value.is("template_string") || stringOf(value) !== null) return "string";
  if (value.is("object") || value.is("array") || value.is("null") || value.is("true") || value.is("false")) return "other";
  return "unknown";
}

function readLegacy(method: string, a: SgNode[]): { form: Response["legacyForm"]; statusNode: SgNode | null; bodyNode: SgNode | null } {
  if (method === "json" || method === "jsonp" || method === "send") {
    if (a.length === 2) {
      const [t0, t1] = [typeOfArg(a[0]), typeOfArg(a[1])];
      const bodyStatus = { form: "body, status" as const, statusNode: a[1], bodyNode: a[0] };
      const statusBody = { form: "status, body" as const, statusNode: a[0], bodyNode: a[1] };
      // json and jsonp read (body, status) when the second is a number; send also needs the first not to be one.
      if (method === "send") {
        if (t0 === "number") return statusBody;
        if (t1 === "number" && t0 !== "unknown") return bodyStatus;
        if (t1 === "string" || t1 === "other") return statusBody;
      } else {
        if (t1 === "number") return bodyStatus;
        if (t1 === "string" || t1 === "other") return statusBody;
      }
      return { form: "unknown", statusNode: null, bodyNode: null };
    }
    if (method === "send" && a.length === 1 && typeOfArg(a[0]) === "number") return { form: "status", statusNode: a[0], bodyNode: null };
    return { form: null, statusNode: null, bodyNode: a[0] ?? null };
  }
  if (method === "redirect") {
    if (a.length === 2) {
      const [t0, t1] = [typeOfArg(a[0]), typeOfArg(a[1])];
      if (t0 === "number") return { form: null, statusNode: a[0], bodyNode: a[1] };
      if (t1 === "number" || t0 === "string") return { form: "url, status", statusNode: a[1], bodyNode: a[0] };
      return { form: "unknown", statusNode: null, bodyNode: null };
    }
    return { form: null, statusNode: null, bodyNode: a[0] ?? null };
  }
  return { form: null, statusNode: null, bodyNode: null };
}

/** Whether a redirect or location target is Express 4's `"back"` (the Referrer, else `/`). */
export function isBack(node: SgNode | null | undefined): boolean {
  return stringOf(node) === "back";
}

export { unquote };
