import type { SgNode } from "codemod/ast-grep";
import type { BeforeHit, CredentialRead, EntryPointHit, FrameworkSecurity, LibrarySecurity, Rejection, SinkHit, SourceHit, SourceKind } from "@codemod-models/security-facts-1";
import { findApps, routeTable, type TableEntry } from "./app.ts";
import { args, findApiCalls, isFunction, paramsOf, stringOf, unwrap, valueOf } from "./bindings.ts";
import { findContextUses, findHandlers, findHttpExceptions, findResponses } from "./context.ts";

/** Reads of the context that hold what the client sent. */
const CONTEXT_MEMBERS: Record<string, SourceKind> = {
  "req.query": "query",
  "req.queries": "query",
  "req.param": "params",
  "req.header": "headers",
  "req.json": "body",
  "req.text": "body",
  "req.formData": "form",
  "req.parseBody": "form",
  "req.arrayBuffer": "body",
  "req.blob": "body",
  "req.bytes": "body",
  "req.valid": "body",
  "req.url": "url",
  "req.path": "url",
  "req.raw": "request",
  "req.bodyCache": "body",
};

/** What Hono's own modules do, as a library's facts. */
const OWN: LibrarySecurity = {
  library: { name: "hono", ecosystem: "npm", modules: ["hono"], modeledFor: "4.x" },
  guards: [
    { api: "jwt", as: "middleware", proves: "authentication", note: "hono/jwt: rejects a request without a valid token" },
    { api: "jwk", as: "middleware", proves: "authentication", note: "hono/jwk" },
    { api: "basicAuth", as: "middleware", proves: "authentication", note: "hono/basic-auth" },
    { api: "bearerAuth", as: "middleware", proves: "authentication", note: "hono/bearer-auth" },
    { api: "csrf", as: "middleware", proves: "csrf", note: "hono/csrf" },
    { api: "verify", as: "check", proves: "authentication", note: "hono/jwt verify() throws on an invalid token" },
    { api: "verifyWithJwks", as: "check", proves: "authentication", note: "hono/jwt verifyWithJwks() throws on an invalid token" },
  ],
  switches: [{ api: "jwk", arg: { arg: 0, option: "allow_anon" }, concern: "jwt-verify", unsafe: [true], note: "hono/jwk lets a request without a token through" }],
  inert: ["Hono", "cors", "logger", "prettyJSON", "secureHeaders", "decode", "sign", "createMiddleware", "createFactory", "HTTPException", "setCookie", "setSignedCookie", "generateCookie", "generateSignedCookie", "deleteCookie", "serveStatic", "validator"],
};

/** A short name for what runs before a handler: the name as written, `name()` for a call, else the node kind. */
const shortText = (node: SgNode): string => {
  if (/^[\w$.]{1,60}$/.test(node.text())) return node.text();
  const callee = node.kind() === "call_expression" ? node.field("function")?.text() ?? "" : "";
  if (/^[\w$.]{1,60}$/.test(callee)) return `${callee}()`;
  return node.kind() === "arrow_function" || node.kind() === "function_expression" ? "inline function" : String(node.kind());
};

/** The function an argument stands for: itself, or the function its name is bound to, in any workspace file. */
function functionOf(node: SgNode | null | undefined, depth = 0): SgNode | null {
  const value = unwrap(node);
  if (!value || depth > 3) return null;
  if (isFunction(value)) return value;
  if (value.is("identifier")) return functionOf(valueOf(value), depth + 1);
  if (value.is("call_expression") && /(^|\.)(createMiddleware|createHandlers)$/.test(value.field("function")?.text() ?? "")) return functionOf(args(value)[0], depth + 1);
  return null;
}

/** A handler written as a wrapper around the handler (`withAuth(async (c) => ...)`): the function inside, and the wrappers' callees. */
function wrapped(arg: SgNode): { handler: SgNode; wrappers: SgNode[] } {
  const wrappers: SgNode[] = [];
  let current = unwrap(arg) ?? arg;
  for (let depth = 0; depth < 4 && current.is("call_expression") && !/(^|\.)(createMiddleware|createHandlers)$/.test(current.field("function")?.text() ?? ""); depth++) {
    const inner = args(current).find((candidate) => isFunction(unwrap(candidate)) || unwrap(candidate)?.is("call_expression"));
    const callee = current.field("function");
    if (!inner || !callee) break;
    wrappers.push(callee);
    current = unwrap(inner) ?? inner;
  }
  return isFunction(current) ? { handler: current, wrappers } : { handler: arg, wrappers: [] };
}

/** The context parameters of the handlers a file holds (containers whose `req` reads are input), and `getCookie()` calls. */
function sources(root: SgNode): SourceHit[] {
  const out: SourceHit[] = [];
  const seen = new Set<string>();
  for (const handler of findHandlers(root)) {
    const context = handler.contextNode;
    if (!context || !context.is("identifier") || context.getRoot().filename() !== root.getRoot().filename()) continue;
    if (seen.has(context.key())) continue;
    seen.add(context.key());
    out.push({ node: context, kind: "request", label: `${context.text()} of a Hono ${handler.kind}`, members: CONTEXT_MEMBERS });
  }
  for (const { node, api } of findApiCalls(root, ["getCookie", "getSignedCookie"])) out.push({ node, kind: "cookies", label: `${api.name}() from hono/cookie` });
  return out;
}

const before = (arg: SgNode, scope: BeforeHit["scope"]): BeforeHit => ({ node: arg, fn: functionOf(arg), label: shortText(unwrap(arg) ?? arg), scope });

function covers(patterns: string[] | null, paths: string[] | null): boolean {
  if (!patterns || !paths) return true;
  return patterns.some((pattern) => {
    if (pattern.includes(":")) return true;
    const wildcard = pattern.includes("*");
    const base = pattern.replace(/\/?\*.*$/, "");
    return paths.some((path) => (wildcard ? base === "" || path === base || path.startsWith(`${base}/`) : path === pattern));
  });
}

const isCatchAll = (entry: TableEntry) => entry.kind === "route" && entry.methods.includes("ALL") && (entry.paths === null || entry.paths.some((path) => path.includes("*")));

/** Every route the apps created in this file serve, through their `route()` mounts, with the middleware that runs before each. */
function entryPoints(root: SgNode): EntryPointHit[] {
  const out: EntryPointHit[] = [];
  for (const app of findApps(root)) {
    const table = routeTable(app);
    table.forEach((entry, index) => {
      if (entry.kind !== "route" || entry.handlerNodes.length === 0) return;
      const { handler, wrappers } = wrapped(entry.handlerNodes.at(-1)!);
      const chain: BeforeHit[] = [];
      for (const earlier of table.slice(0, index)) {
        if (!(earlier.kind === "middleware" || isCatchAll(earlier)) || !covers(earlier.paths, entry.paths)) continue;
        const scope = earlier.appNode?.key() === entry.appNode?.key() && earlier.mountNodes.length === entry.mountNodes.length ? "router" : "app";
        for (const fn of earlier.handlerNodes) chain.push(before(fn, scope));
      }
      for (const fn of entry.handlerNodes.slice(0, -1)) chain.push(before(fn, "route"));
      for (const callee of wrappers) chain.push(before(callee, "route"));
      for (const method of entry.methods.length ? entry.methods : ["ALL"]) {
        for (const path of entry.paths ?? [null]) {
          out.push({ node: handler, fn: functionOf(handler), kind: "http", label: `${method} ${path ?? "<dynamic path>"}`, method, path: path ?? undefined, site: entry.node, before: chain });
        }
      }
    });
  }
  return out;
}

/** `c.redirect(url)`. */
function sinks(root: SgNode): SinkHit[] {
  const out: SinkHit[] = [];
  for (const response of findResponses(root)) {
    if (response.kind === "redirect" && response.bodyNode) out.push({ call: response.node, kind: "redirect", args: [response.bodyNode], api: "hono.c.redirect", library: "hono" });
  }
  return out;
}

/** What a function reads through its context that identifies the caller, and how it refuses. */
function guardShape(fn: SgNode): { reads: CredentialRead[]; rejects: Rejection[] } {
  const reads: CredentialRead[] = [];
  const rejects: Rejection[] = [];
  const context = paramsOf(fn)[0];
  for (const use of findContextUses(fn)) {
    if (use.member === "req.header") {
      const name = (stringOf(use.argNodes[0]) ?? "").toLowerCase();
      if (name === "authorization" || name === "proxy-authorization") reads.push({ node: use.node, what: "authorization-header" });
      else if (name === "cookie") reads.push({ node: use.node, what: "cookie" });
      else if (/(^|-)(api-?key|token|auth)(-|$)/.test(name)) reads.push({ node: use.node, what: "api-key-header" });
    } else if (use.member === "get" || use.member.startsWith("var.")) {
      const name = use.member === "get" ? stringOf(use.argNodes[0]) ?? "" : use.member.slice(4);
      if (/^(user|userId|session|jwtPayload|auth|account|principal)$/.test(name)) reads.push({ node: use.node, what: name === "session" ? "session" : "user" });
    }
  }
  for (const { node } of findApiCalls(fn, ["getCookie", "getSignedCookie"])) reads.push({ node, what: "cookie" });
  for (const response of findResponses(fn)) {
    if (response.status === 401) rejects.push({ node: response.node, how: "status-401" });
    else if (response.status === 403) rejects.push({ node: response.node, how: "status-403" });
    else if (response.status === 404) rejects.push({ node: response.node, how: "not-found" });
    else if (response.kind === "redirect") rejects.push({ node: response.node, how: "redirect" });
  }
  for (const exception of findHttpExceptions(fn)) {
    if (exception.status === 401) rejects.push({ node: exception.node, how: "status-401" });
    else if (exception.status === 403) rejects.push({ node: exception.node, how: "status-403" });
  }
  for (const thrown of fn.findAll({ rule: { kind: "throw_statement" } })) rejects.push({ node: thrown, how: "throw" });
  if (context?.is("identifier")) {
    for (const call of fn.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function");
      if (callee?.is("member_expression") && callee.field("object")?.text() === context.text() && callee.field("property")?.text() === "status" && /^40[13]$/.test(args(call)[0]?.text() ?? "")) {
        rejects.push({ node: call, how: args(call)[0]!.text() === "401" ? "status-401" : "status-403" });
      }
    }
  }
  return { reads, rejects };
}

/** Hono as the security models see it: where input enters, what runs before a route, and the guards its own modules ship. */
export function security(): FrameworkSecurity {
  return { framework: OWN.library, sources, entryPoints, sinks, guardShape, library: OWN };
}
