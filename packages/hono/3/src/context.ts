import type { SgNode } from "codemod/ast-grep";
import { findErrorHandlers, findMiddleware, findRoutes } from "./app.ts";
import {
  apiOf,
  args,
  findApiCalls,
  isApi,
  isFunction,
  paramTypeOf,
  paramsOf,
  stringOf,
  unwrap,
  usesOf,
  valueOf,
} from "./bindings.ts";

/** A function Hono calls with a Context. */
export interface Handler {
  /** The function, or the argument when it isn't one (a middleware factory's call, an unresolved name). */
  node: SgNode;
  /** The function itself, in any workspace file, or null when the argument isn't one (`cors()`). */
  functionNode: SgNode | null;
  /** The context parameter (`c`), or null when the function takes none. */
  contextNode: SgNode | null;
  /** The `next` parameter, or null. */
  nextNode: SgNode | null;
  /**
   * `handler` (a route's last handler), `middleware` (`use()`, a route's earlier handlers,
   * `createMiddleware`), `onError`, `notFound`, `validator` (the function `validator()` takes),
   * or `typed` (a function with a parameter typed `Context`).
   */
  kind: "handler" | "middleware" | "onError" | "notFound" | "validator" | "typed";
  /** The call that registers it, or null for a `typed` function. */
  siteNode: SgNode | null;
}

/** A use of a handler's context. */
export interface ContextUse {
  /** The call when the use is called (`c.json(...)`), else the member expression, else the bare `c`. */
  node: SgNode;
  /** The context reference itself. */
  contextNode: SgNode;
  /** The handler's function. */
  handlerNode: SgNode;
  /**
   * What it reads: `json`, `req.param`, `req.header`, `var.user`, `env.DB`, `set`, `get`...
   * Two segments under `req`, `var` and `env`, one otherwise; `""` for the context itself
   * (passed to a function, destructured).
   */
  member: string;
  called: boolean;
  argNodes: SgNode[];
}

/** A response a handler returns through its context. */
export interface Response {
  node: SgNode;
  /** `json`, `text`, `html`, `body`, `redirect`, `notFound`, `newResponse`, or `stream`, `streamText`, `streamSSE` (`hono/streaming`). */
  kind: string;
  contextNode: SgNode;
  handlerNode: SgNode | null;
  /** The status as written (`404` for `notFound`, `302` for a `redirect` with none), null when not a number literal or not given. */
  status: number | null;
  statusNode: SgNode | null;
  /** The body (or location) argument, or null. */
  bodyNode: SgNode | null;
}

/** `validator(target, fn)` from `hono/validator`. */
export interface Validator {
  node: SgNode;
  /** `json`, `form`, `query`, `param`, `header`, `cookie`; null when not static. */
  target: string | null;
  functionNode: SgNode | null;
}

/** `new HTTPException(status, options)` from `hono/http-exception`. */
export interface HttpException {
  node: SgNode;
  status: number | null;
  statusNode: SgNode | null;
  /** The options object (`{ message, res, cause }`), or null. */
  optionsNode: SgNode | null;
  /** `message` in the options, when written there. */
  messageNode: SgNode | null;
}

const RESPONSES: Record<string, { status: number | null; default: number | null }> = {
  json: { status: 1, default: null },
  text: { status: 1, default: null },
  html: { status: 1, default: null },
  body: { status: 1, default: null },
  redirect: { status: 1, default: 302 },
  notFound: { status: null, default: 404 },
  newResponse: { status: 1, default: null },
  jsonT: { status: 1, default: null },
  // The status (or a ResponseInit) is the second argument; the body is the callback.
  stream: { status: 1, default: null },
  streamText: { status: 1, default: null },
};
const STREAMS = ["stream", "streamText", "streamSSE"];

/** The function an argument stands for: itself, or the function a name is bound to (any workspace file). */
function functionOf(node: SgNode | null | undefined): SgNode | null {
  const value = unwrap(node);
  if (!value) return null;
  if (isFunction(value)) return value;
  if (value.is("identifier")) {
    const bound = valueOf(value);
    return bound && isFunction(bound) ? bound : null;
  }
  return null;
}

function handler(argument: SgNode, kind: Handler["kind"], siteNode: SgNode | null, contextIndex = 0): Handler {
  const fn = functionOf(argument);
  const params = fn ? paramsOf(fn) : [];
  const context = params[contextIndex] ?? null;
  const next = contextIndex === 0 ? (params[1] ?? null) : null;
  return {
    node: fn && unwrap(argument)?.key() === fn.key() ? fn : argument,
    functionNode: fn,
    contextNode: context?.is("identifier") ? context : null,
    nextNode: next?.is("identifier") ? next : null,
    kind,
    siteNode,
  };
}

/** `createFactory()` results' `createHandlers`/`createMiddleware` calls, and `createMiddleware` from `hono/factory`. */
function factoryHandlers(node: SgNode): Handler[] {
  const out: Handler[] = [];
  for (const { node: call } of findApiCalls(node, ["createMiddleware"])) {
    const fn = args(call)[0];
    if (fn) out.push(handler(fn, "middleware", call));
  }
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    const callee = call.field("function")!;
    const method = callee.field("property")?.text();
    if (method !== "createHandlers" && method !== "createMiddleware") continue;
    const object = unwrap(callee.field("object"));
    const factory = object?.is("identifier") ? valueOf(object) : object;
    if (!factory?.is("call_expression") || !isApi(factory.field("function"), "createFactory")) continue;
    const list = args(call);
    list.forEach((fn, i) => out.push(handler(fn, method === "createMiddleware" || i < list.length - 1 ? "middleware" : "handler", call)));
  }
  return out;
}

function validators(node: SgNode): Handler[] {
  return findApiCalls(node, ["validator"]).flatMap(({ node: call }) => {
    const fn = args(call)[1];
    return fn ? [handler(fn, "validator", call, 1)] : [];
  });
}

/** Functions in `node`'s subtree with a parameter typed `Context` from Hono. */
function typedHandlers(node: SgNode): Handler[] {
  const out: Handler[] = [];
  for (const fn of node.findAll({ rule: { any: [{ kind: "arrow_function" }, { kind: "function_expression" }, { kind: "function_declaration" }, { kind: "method_definition" }] } })) {
    const params = paramsOf(fn);
    const index = params.findIndex((p) => {
      const type = paramTypeOf(p);
      const named = type?.is("generic_type") ? type.field("name") : type;
      return !!named && isApi(named, "Context");
    });
    if (index < 0) continue;
    const context = params[index];
    out.push({ node: fn, functionNode: fn, contextNode: context.is("identifier") ? context : null, nextNode: null, kind: "typed", siteNode: null });
  }
  return out;
}

/** Every handler registered in `node`'s file, by where it is registered. */
function registeredHandlers(node: SgNode): Handler[] {
  const out: Handler[] = [];
  for (const route of findRoutes(node)) {
    route.middlewareNodes.forEach((m) => out.push(handler(m, "middleware", route.node)));
    if (route.handlerNode) out.push(handler(route.handlerNode, "handler", route.node));
  }
  for (const m of findMiddleware(node)) m.handlerNodes.forEach((h) => out.push(handler(h, "middleware", m.node)));
  for (const e of findErrorHandlers(node)) {
    if (e.handlerNode) out.push(handler(e.handlerNode, e.kind, e.node, e.kind === "onError" ? 1 : 0));
  }
  out.push(...factoryHandlers(node), ...validators(node));
  return out;
}

/** The handler a function is: registered (in any workspace file) or typed `Context`; null otherwise. */
export function handlerOf(fn: SgNode): Handler | null {
  if (!isFunction(fn)) return null;
  // Registered where it is written...
  let site = fn.parent();
  while (site && (site.is("parenthesized_expression") || site.is("as_expression"))) site = site.parent();
  if (site?.is("arguments")) {
    const call = site.parent();
    if (call) {
      const found = registeredHandlers(call).find((h) => h.functionNode?.key() === fn.key());
      if (found) return found;
    }
  }
  // ...or through the name it is declared with.
  const name = nameOf(fn);
  if (name) {
    for (const use of usesOf(name)) {
      const holder = use.parent();
      const call = holder?.is("arguments") ? holder.parent() : null;
      if (!call) continue;
      const found = registeredHandlers(call).find((h) => h.functionNode?.key() === fn.key());
      if (found) return found;
    }
  }
  return typedHandlers(fn).find((h) => h.node.key() === fn.key()) ?? null;
}

function nameOf(fn: SgNode): SgNode | null {
  if (fn.is("function_declaration")) return fn.field("name");
  let holder = fn.parent();
  while (holder && (holder.is("parenthesized_expression") || holder.is("as_expression") || holder.is("satisfies_expression"))) holder = holder.parent();
  if (holder?.is("variable_declarator") && holder.field("name")?.is("identifier")) return holder.field("name");
  return null;
}

/**
 * Handlers in `node`'s subtree: functions registered on an app there, and
 * functions written there that are registered elsewhere (by name, in any
 * workspace file), or typed `Context`. A middleware factory call (`cors()`)
 * is a handler with no function.
 */
export function findHandlers(node: SgNode): Handler[] {
  const seen = new Set<string>();
  const out: Handler[] = [];
  const add = (h: Handler) => {
    const key = `${h.node.key()}:${h.kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(h);
  };
  registeredHandlers(node).forEach(add);
  const inside = (fn: SgNode | null) => !!fn && (fn.key() === node.key() || node.contains(fn));
  for (const fn of node.findAll({ rule: { any: [{ kind: "arrow_function" }, { kind: "function_expression" }, { kind: "function_declaration" }] } })) {
    if (out.some((h) => h.functionNode?.key() === fn.key())) continue;
    const name = nameOf(fn);
    if (!name) continue;
    const found = handlerOf(fn);
    if (found && inside(found.functionNode)) add(found);
  }
  typedHandlers(node).forEach((h) => {
    if (!out.some((o) => o.functionNode?.key() === h.functionNode?.key())) add(h);
  });
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The innermost handler whose function contains `node` (or is it), or null. */
export function contextOf(node: SgNode): Handler | null {
  for (const candidate of [node, ...node.ancestors()]) {
    if (!isFunction(candidate)) continue;
    const found = handlerOf(candidate);
    if (found) return found;
  }
  return null;
}

function contextUse(reference: SgNode, handlerNode: SgNode): ContextUse {
  const segments: string[] = [];
  let current = reference;
  for (;;) {
    const parent = current.parent();
    if (parent?.is("member_expression") && parent.field("object")?.key() === current.key()) {
      segments.push(parent.field("property")?.text() ?? "");
    } else if (parent?.is("subscript_expression") && parent.field("object")?.key() === current.key()) {
      const key = stringOf(parent.field("index"));
      if (key === null) break;
      segments.push(key);
    } else break;
    current = parent;
    const depth = ["req", "var", "env"].includes(segments[0]) ? 2 : 1;
    if (segments.length >= depth) break;
  }
  const parent = current.parent();
  const called = !!parent?.is("call_expression") && parent.field("function")?.key() === current.key() && segments.length > 0;
  return {
    node: called ? parent! : current,
    contextNode: reference,
    handlerNode,
    member: segments.join("."),
    called,
    argNodes: called ? args(parent!) : [],
  };
}

/** Uses of a handler's context in `node`'s subtree (`c.json(...)`, `c.req.param("id")`, `c.var.user`), in source order. */
export function findContextUses(node: SgNode): ContextUse[] {
  const out: ContextUse[] = [];
  const seen = new Set<string>();
  const handlers = [...findHandlers(node)];
  // Handlers around `node` too, when it is inside one.
  const around = contextOf(node);
  if (around) handlers.push(around);
  for (const h of handlers) {
    if (!h.contextNode || !h.functionNode) continue;
    for (const ref of usesOf(h.contextNode)) {
      if (seen.has(ref.key())) continue;
      if (!(node.key() === ref.key() || node.contains(ref))) continue;
      if (!h.functionNode.contains(ref)) continue;
      seen.add(ref.key());
      out.push(contextUse(ref, h.functionNode));
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function numberOf(node: SgNode | null | undefined): number | null {
  const value = unwrap(node);
  if (value?.is("number")) return Number(value.text());
  if (value?.is("identifier")) {
    const bound = valueOf(value);
    return bound?.is("number") ? Number(bound.text()) : null;
  }
  return null;
}

/** Responses made through a handler's context in `node`'s subtree, with their status, in source order. */
export function findResponses(node: SgNode): Response[] {
  const out: Response[] = [];
  for (const use of findContextUses(node)) {
    if (use.called && use.member in RESPONSES) {
      const shape = RESPONSES[use.member];
      const statusNode = shape.status === null ? null : (use.argNodes[shape.status] ?? null);
      out.push({
        node: use.node,
        kind: use.member,
        contextNode: use.contextNode,
        handlerNode: use.handlerNode,
        status: statusNode ? numberOf(statusNode) : shape.default,
        statusNode,
        bodyNode: use.member === "notFound" ? null : (use.argNodes[0] ?? null),
      });
    } else if (use.member === "") {
      const call = use.node.parent()?.parent();
      const api = call?.is("call_expression") ? apiOf(call.field("function")) : null;
      if (api && api.module === "hono/streaming" && STREAMS.includes(api.name) && args(call!)[0]?.key() === use.node.key()) {
        out.push({ node: call!, kind: api.name, contextNode: use.contextNode, handlerNode: use.handlerNode, status: null, statusNode: null, bodyNode: args(call!)[1] ?? null });
      }
    }
  }
  return out;
}

/** `validator(target, fn)` calls from `hono/validator` in `node`'s subtree. */
export function findValidators(node: SgNode): Validator[] {
  return findApiCalls(node, ["validator"]).map(({ node: call }) => {
    const [target, fn] = args(call);
    return { node: call, target: stringOf(target), functionNode: functionOf(fn) };
  });
}

/** `new HTTPException(...)` in `node`'s subtree. */
export function findHttpExceptions(node: SgNode): HttpException[] {
  return findApiCalls(node, ["HTTPException"])
    .filter((c) => c.node.is("new_expression"))
    .map(({ node: call }) => {
      const [statusNode, options] = args(call);
      const object = unwrap(options);
      const message = object?.is("object")
        ? object.children().find((p) => p.is("pair") && p.field("key")?.text() === "message")?.field("value") ?? null
        : null;
      return { node: call, status: numberOf(statusNode), statusNode: statusNode ?? null, optionsNode: options ?? null, messageNode: message };
    });
}
