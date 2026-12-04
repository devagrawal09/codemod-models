import type { SgNode } from "codemod/ast-grep";
import type { BeforeHit, CredentialRead, EntryPointHit, FrameworkSecurity, LibrarySecurity, Rejection, SinkHit, SourceHit, SourceKind } from "@codemod-models/security-facts-1";
import { findApps, findRoutes, routeTable, setInferApps, type TableEntry } from "./app.ts";
import { args, isFunction, unwrap } from "./bindings.ts";
import { asHandler, findHandlers, findRequestUses, findResponses, handlerFunction, type Handler } from "./handlers.ts";
import { resolveValue, stringOf } from "./values.ts";

/** Properties and methods of `req` that hold what the client sent. */
const REQUEST_MEMBERS: Record<string, SourceKind> = {
  query: "query",
  params: "params",
  param: "params",
  body: "body",
  headers: "headers",
  rawHeaders: "headers",
  get: "headers",
  header: "headers",
  cookies: "cookies",
  signedCookies: "cookies",
  file: "file",
  files: "file",
  url: "url",
  originalUrl: "url",
  path: "url",
  baseUrl: "url",
  hostname: "headers",
  host: "headers",
  subdomains: "headers",
  ip: "headers",
  ips: "headers",
  protocol: "headers",
};

/** What Express's own exports do, as a library's facts: its built-in middleware parse and serve, and guard nothing. */
const OWN: LibrarySecurity = {
  library: { name: "express", ecosystem: "npm", modules: ["express"], modeledFor: "4.x" },
  sinks: [{ api: "static", kind: "path", args: [0], note: "the root directory decides what is served" }],
  inert: ["default", "Router", "Route", "json", "urlencoded", "raw", "text", "static", "application", "request", "response"],
};

/** Properties other middleware conventionally puts on `req` to say who is calling. Express defines none of them. */
const IDENTITY_PROPERTIES: Record<string, CredentialRead["what"]> = {
  session: "session",
  sessionID: "session",
  user: "user",
  auth: "user",
  userId: "user",
  account: "user",
  isAuthenticated: "user",
  isUnauthenticated: "user",
  token: "token-param",
  apiKey: "api-key-header",
};

/** A short name for what runs before a handler: the name as written, `name()` for a call, else the node kind. */
const shortText = (node: SgNode): string => {
  if (/^[\w$.]{1,60}$/.test(node.text())) return node.text();
  const callee = node.kind() === "call_expression" ? node.field("function")?.text() ?? "" : "";
  if (/^[\w$.]{1,60}$/.test(callee)) return `${callee}()`;
  return node.kind() === "arrow_function" || node.kind() === "function_expression" ? "inline function" : String(node.kind());
};

/** The request parameters of the handlers a file holds or registers: each is a container whose listed members are input. */
function sources(root: SgNode, inferApps: boolean): SourceHit[] {
  const out: SourceHit[] = [];
  const seen = new Set<string>();
  setInferApps(inferApps);
  for (const handler of findHandlers(root)) {
    const req = handler.reqNode;
    if (!req) continue;
    const key = `${req.getRoot().filename()}:${req.key()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (req.is("identifier")) out.push({ node: req, kind: "request", label: `${req.text()} of an Express ${handler.kind} handler`, members: REQUEST_MEMBERS });
    else {
      for (const part of req.findAll({ rule: { any: [{ kind: "shorthand_property_identifier_pattern" }, { kind: "pair_pattern" }] } })) {
        const name = part.is("pair_pattern") ? part.field("key")?.text() ?? "" : part.text();
        const kind = REQUEST_MEMBERS[name];
        if (kind) out.push({ node: part.is("pair_pattern") ? part.field("value") ?? part : part, kind, label: `${name} destructured from the request` });
      }
    }
  }
  return out;
}

/** Handler arguments with a name bound to an array of handlers (`const guards = [a, b]`) written out. */
function expand(nodes: readonly SgNode[], depth = 0): SgNode[] {
  return nodes.flatMap((node) => {
    const value = depth < 3 && (unwrap(node)?.is("identifier") || unwrap(node)?.is("member_expression")) ? resolveValue(node) : null;
    return value?.is("array") ? expand(value.children().filter((child) => child.isNamed() && !child.is("comment")), depth + 1) : [node];
  });
}

function before(arg: SgNode, scope: BeforeHit["scope"]): BeforeHit {
  return { node: arg, fn: handlerFunction(arg), label: shortText(unwrap(arg) ?? arg), scope };
}

/**
 * A handler argument written as a wrapper around the handler (`withAuth(async (req, res) => ...)`):
 * the function inside, and the wrappers' callees, outermost first. An argument that is not one is itself.
 */
function wrapped(arg: SgNode): { handler: SgNode; wrappers: SgNode[] } {
  const wrappers: SgNode[] = [];
  let current = unwrap(arg) ?? arg;
  if (current.is("identifier") || current.is("member_expression")) current = resolveValue(current) ?? current;
  for (let depth = 0; depth < 4 && current.is("call_expression"); depth++) {
    const inner = args(current).find((candidate) => isFunction(unwrap(candidate)) || unwrap(candidate)?.is("call_expression"));
    const callee = current.field("function");
    if (!inner || !callee) break;
    wrappers.push(callee);
    current = unwrap(inner) ?? inner;
  }
  return isFunction(current) ? { handler: current, wrappers } : { handler: arg, wrappers: [] };
}

const pathCovers = (prefixes: string[] | null, paths: string[] | null) => {
  if (!prefixes || !paths) return true;
  return prefixes.some((prefix) => {
    const base = prefix.replace(/\/+$/, "").replace(/\/?[*{(].*$/, "");
    return base === "" || paths.some((path) => path === base || path.startsWith(`${base}/`));
  });
};

const isCatchAll = (entry: TableEntry) => entry.kind === "route" && entry.methods.includes("ALL") && (entry.paths === null || entry.paths.some((path) => /[*{(]/.test(path)));

/** Every route the apps and routers created in this file serve, through their mounts, with the middleware that runs before each. */
function entryPoints(root: SgNode, inferApps: boolean): EntryPointHit[] {
  const out: EntryPointHit[] = [];
  setInferApps(inferApps);
  if (inferApps) {
    for (const route of findRoutes(root)) {
      if (route.appNode !== null || route.handlerNodes.length === 0) continue;
      const { handler, wrappers } = wrapped(route.handlerNodes.at(-1)!);
      const receiver = route.node.field("function")?.field("object") ?? route.node;
      const chain: BeforeHit[] = [{ node: receiver, fn: null, label: "the app this is registered on, which is not in reach", scope: "app" }, ...route.middlewareNodes.map((fn) => before(fn, "route")), ...wrappers.map((callee) => before(callee, "route"))];
      for (const path of route.paths ?? [null]) out.push({ node: handler, fn: handlerFunction(handler), kind: "http", label: `${route.method} ${path ?? "<dynamic path>"}`, method: route.method, path: path ?? undefined, site: route.node, before: chain });
    }
  }
  for (const app of findApps(root)) {
    const table = routeTable(app);
    table.forEach((entry, index) => {
      if (entry.kind !== "route" || entry.handlerNodes.length === 0) return;
      const handlers = expand(entry.handlerNodes);
      const { handler, wrappers } = wrapped(handlers.at(-1)!);
      const chain: BeforeHit[] = [];
      for (const earlier of table.slice(0, index)) {
        if (earlier.kind === "middleware" && pathCovers(earlier.paths, entry.paths)) {
          const scope = earlier.appNode?.key() === entry.appNode?.key() && earlier.mountNodes.length === entry.mountNodes.length ? "router" : "app";
          for (const fn of expand(earlier.handlerNodes)) chain.push(before(fn, scope));
        } else if (isCatchAll(earlier) && pathCovers(earlier.paths, entry.paths)) {
          for (const fn of expand(earlier.handlerNodes)) chain.push(before(fn, "app"));
        }
      }
      for (const fn of handlers.slice(0, -1)) chain.push(before(fn, "route"));
      for (const callee of wrappers) chain.push(before(callee, "route"));
      const method = entry.methods[0] ?? "ALL";
      for (const path of entry.paths ?? [null]) {
        out.push({ node: handler, fn: handlerFunction(handler), kind: "http", label: `${method} ${path ?? "<dynamic path>"}`, method, path: path ?? undefined, site: entry.node, before: chain });
      }
    });
  }
  return out;
}

/** `res.sendFile(path)` and `res.download(path)` without a `root` option, and `res.redirect(url)`. */
function sinks(root: SgNode, inferApps: boolean): SinkHit[] {
  const out: SinkHit[] = [];
  setInferApps(inferApps);
  for (const handler of findHandlers(root)) {
    if (handler.node.getRoot().filename() !== root.getRoot().filename()) continue;
    for (const response of findResponses(handler)) {
      if (response.method === "sendFile" || response.method === "sendfile" || response.method === "download") {
        const options = response.argNodes.slice(1).map((arg) => resolveValue(arg) ?? arg).find((arg) => arg.is("object"));
        const rooted = options?.children().some((child) => child.is("pair") && child.field("key")?.text().replace(/^["']|["']$/g, "") === "root");
        if (!rooted && response.bodyNode) out.push({ call: response.node, kind: "path", args: [response.bodyNode], api: `express.res.${response.method}`, library: "express" });
      } else if (response.method === "redirect" && response.bodyNode) {
        out.push({ call: response.node, kind: "redirect", args: [response.bodyNode], api: "express.res.redirect", library: "express" });
      }
    }
  }
  return out;
}

/** What a function reads from the request that identifies the caller, and how it refuses. */
function guardShape(fn: SgNode): { reads: CredentialRead[]; rejects: Rejection[] } {
  const handler: Handler = asHandler(fn, "middleware");
  const reads: CredentialRead[] = [];
  const rejects: Rejection[] = [];
  for (const use of findRequestUses(handler)) {
    if (use.written) continue;
    if (use.member === "headers" || use.member === "get" || use.member === "header") {
      const name = (typeof use.key === "string" ? use.key : stringOf(use.argNodes[0]) ?? "").replace(/^["']|["']$/g, "").toLowerCase();
      if (name === "authorization" || name === "proxy-authorization") reads.push({ node: use.node, what: "authorization-header" });
      else if (/(^|-)(api-?key|token|auth)(-|$)/.test(name)) reads.push({ node: use.node, what: "api-key-header" });
      else if (name === "cookie") reads.push({ node: use.node, what: "cookie" });
    } else if (use.member === "cookies" || use.member === "signedCookies") reads.push({ node: use.node, what: "cookie" });
    else if (IDENTITY_PROPERTIES[use.member]) reads.push({ node: use.node, what: IDENTITY_PROPERTIES[use.member]! });
  }
  for (const response of findResponses(handler)) {
    if (response.status === 401) rejects.push({ node: response.node, how: "status-401" });
    else if (response.status === 403) rejects.push({ node: response.node, how: "status-403" });
    else if (response.status === 404) rejects.push({ node: response.node, how: "not-found" });
    else if (response.method === "redirect") rejects.push({ node: response.node, how: "redirect" });
  }
  const next = handler.nextNode?.is("identifier") ? handler.nextNode.text() : null;
  const body = fn.field("body");
  if (next && body) {
    for (const call of body.findAll({ rule: { kind: "call_expression" } })) {
      if (call.field("function")?.text() === next && args(call).length > 0 && args(call)[0]!.text() !== "'route'" && args(call)[0]!.text() !== '"route"') rejects.push({ node: call, how: "next-error" });
    }
  }
  for (const thrown of body?.findAll({ rule: { kind: "throw_statement" } }) ?? []) rejects.push({ node: thrown, how: "throw" });
  return { reads, rejects };
}

/** Express as the security models see it: where input enters, what runs before a route, and its own file and redirect responses. */
export function security(options: { inferApps?: boolean } = {}): FrameworkSecurity {
  const inferApps = options.inferApps === true;
  return {
    framework: OWN.library,
    library: OWN,
    sources: (root) => sources(root, inferApps),
    entryPoints: (root) => entryPoints(root, inferApps),
    sinks: (root) => sinks(root, inferApps),
    guardShape,
  };
}
