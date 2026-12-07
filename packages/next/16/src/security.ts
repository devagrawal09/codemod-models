import type { SgNode } from "codemod/ast-grep";
import type { BeforeHit, CredentialRead, EntryPointHit, FrameworkSecurity, LibrarySecurity, Rejection, SinkHit, SourceHit, SourceKind } from "@codemod-models/security-facts-1";
import { findRouteHandlers, findServerActions, isServerActionModule, middlewareOf, routeOf, type Route } from "./read.ts";
import { fileOf, findExports, isFunction, isNextApi, localDeclaration, nextImportOf } from "./syntax.ts";

const OPTIONS = { checkVersion: false };

/** Reads of a route handler's `Request` / `NextRequest` that hold what the client sent. */
const REQUEST_MEMBERS: Record<string, SourceKind> = {
  url: "url",
  "nextUrl.searchParams": "search-params",
  "nextUrl.pathname": "url",
  "nextUrl.search": "search-params",
  "nextUrl.href": "url",
  "nextUrl.host": "headers",
  "nextUrl.hostname": "headers",
  "nextUrl.origin": "headers",
  json: "body",
  text: "body",
  formData: "form",
  arrayBuffer: "body",
  blob: "body",
  bytes: "body",
  body: "body",
  headers: "headers",
  cookies: "cookies",
};

/**
 * What Next.js's own modules do, as a library's facts: `redirect` and `permanentRedirect` take a URL, and `cookies()`
 * and `headers()` only read. `NextResponse.redirect` is left out: it is nearly always given `new URL(path, request.url)`,
 * whose origin is the request's own.
 */
const OWN: LibrarySecurity = {
  library: { name: "next", ecosystem: "npm", modules: ["next"], modeledFor: "16.x" },
  sinks: [
    { api: "redirect", kind: "redirect", args: [0], note: "next/navigation" },
    { api: "permanentRedirect", kind: "redirect", args: [0], note: "next/navigation" },
  ],
  inert: ["cookies", "headers", "draftMode", "notFound", "unauthorized", "forbidden", "NextResponse", "NextResponse.json", "NextResponse.next", "NextRequest", "useRouter", "usePathname"],
};

const parametersOf = (fn: SgNode): SgNode[] => {
  if (fn.kind() === "arrow_function" && fn.field("parameter")) return [fn.field("parameter")!];
  return (fn.field("parameters")?.children() ?? []).filter((child) => child.isNamed() && child.kind() !== "comment").map((parameter) => parameter.field("pattern") ?? parameter.field("name") ?? parameter);
};

/** The route file a node is in, or null outside a Next.js app. */
function routeAt(node: SgNode): Route | null {
  try {
    return routeOf(node, OPTIONS);
  } catch {
    return null;
  }
}

/** A prop Next.js passes (`params`, `searchParams`) taken from a parameter: destructured, or the whole object as a container. */
function propSources(parameter: SgNode | undefined, props: Record<string, SourceKind>, what: string): SourceHit[] {
  if (!parameter) return [];
  if (parameter.kind() === "identifier") return [{ node: parameter, kind: "request", label: `${parameter.text()} of ${what}`, members: props }];
  const out: SourceHit[] = [];
  for (const part of parameter.findAll({ rule: { any: [{ kind: "shorthand_property_identifier_pattern" }, { kind: "pair_pattern" }] } })) {
    const name = part.kind() === "pair_pattern" ? part.field("key")?.text() ?? "" : part.text();
    const kind = props[name];
    if (kind) out.push({ node: part.kind() === "pair_pattern" ? part.field("value") ?? part : part, kind, label: `${name} of ${what}` });
  }
  return out;
}

/** What a route export is: the handler function, and the wrappers around it (`withAuth(async (req) => ...)`), outermost first. */
function unwrapHandler(root: SgNode, value: SgNode | null): { fn: SgNode | null; wrappers: SgNode[] } {
  const wrappers: SgNode[] = [];
  let current = value;
  for (let depth = 0; current && depth < 4; depth++) {
    if (isFunction(current)) return { fn: current, wrappers };
    if (current.kind() === "identifier") {
      current = localDeclaration(root, current.text())?.valueNode ?? null;
      continue;
    }
    if (current.kind() !== "call_expression") break;
    const callee = current.field("function");
    const inner: SgNode | null = (current.field("arguments")?.children() ?? []).find((child) => child.isNamed() && (isFunction(child) || child.kind() === "identifier" || child.kind() === "call_expression")) ?? null;
    if (callee) wrappers.push(callee);
    current = inner;
  }
  return { fn: null, wrappers };
}

const wrapperFunction = (root: SgNode, callee: SgNode): SgNode | null => {
  if (callee.kind() !== "identifier") return null;
  const local = localDeclaration(root, callee.text())?.valueNode ?? null;
  return local && isFunction(local) ? local : null;
};

/** Inputs of the route handlers, server actions, pages and layouts in a file, and `headers()` / `cookies()` calls. */
function sources(root: SgNode): SourceHit[] {
  const out: SourceHit[] = [];
  const route = routeAt(root);
  if (route?.kind === "route" || route?.kind === "api") {
    for (const exported of findExports(root)) {
      if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|default)$/.test(exported.name)) continue;
      const { fn } = unwrapHandler(root, exported.functionNode ?? exported.valueNode);
      if (!fn) continue;
      const [request, context] = parametersOf(fn);
      if (request?.kind() === "identifier") out.push({ node: request, kind: "request", label: `${request.text()} of the ${exported.name} route handler`, members: route.kind === "api" ? { query: "query", body: "body", headers: "headers", cookies: "cookies", url: "url" } : REQUEST_MEMBERS });
      out.push(...propSources(context, { params: "params" }, `the ${exported.name} route handler`));
    }
  }
  if (route && (route.kind === "page" || route.kind === "layout") && route.router === "app") {
    const component = findExports(root).find((exported) => exported.name === "default")?.functionNode;
    if (component) out.push(...propSources(parametersOf(component)[0], route.kind === "page" ? { params: "params", searchParams: "search-params" } : { params: "params" }, `the ${route.kind}`));
  }
  const actions = findServerActions(root).map((action) => ({ node: action.node, name: action.name }));
  if (isServerActionModule(root)) {
    for (const exported of findExports(root)) {
      if (exported.functionNode || exported.valueNode?.kind() !== "call_expression") continue;
      const { fn } = unwrapHandler(root, exported.valueNode);
      if (fn) actions.push({ node: fn, name: exported.name });
    }
  }
  for (const action of actions) {
    for (const parameter of parametersOf(action.node)) {
      if (parameter.kind() === "identifier") out.push({ node: parameter, kind: "body", label: `argument ${parameter.text()} of the server action ${action.name ?? "<inline>"}` });
      else for (const part of parameter.findAll({ rule: { kind: "shorthand_property_identifier_pattern" } })) out.push({ node: part, kind: "body", label: `argument of the server action ${action.name ?? "<inline>"}` });
    }
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (isNextApi(callee, "next/headers", "headers")) out.push({ node: call, kind: "headers", label: "headers() from next/headers" });
    else if (isNextApi(callee, "next/headers", "cookies")) out.push({ node: call, kind: "cookies", label: "cookies() from next/headers" });
  }
  return out;
}

/** The proxy (or middleware) that runs before a path, when its matcher covers the path or cannot be read. */
function proxyBefore(root: SgNode, path: string | null): BeforeHit[] {
  let proxy;
  try {
    proxy = middlewareOf(root, OPTIONS);
  } catch {
    return [];
  }
  if (!proxy) return [];
  const covers = !proxy.matcher || path === null || proxy.matcher.some((pattern) => {
    const base = pattern.replace(/\/?(:|\(|\*).*$/, "");
    return base === "" || path === base || path.startsWith(`${base}/`);
  });
  return covers ? [{ node: proxy.functionNode ?? proxy.node, fn: proxy.functionNode, label: proxy.file, scope: "app" }] : [];
}

/** Route handlers, server actions and pages in a file, with the proxy and wrappers that run before each. */
function entryPoints(root: SgNode): EntryPointHit[] {
  const out: EntryPointHit[] = [];
  const route = routeAt(root);
  const file = fileOf(root);
  if (route?.kind === "route" || route?.kind === "api") {
    for (const handler of findRouteHandlers(root, OPTIONS)) {
      const exported = findExports(root).find((candidate) => candidate.node.equals(handler.exportNode) && (candidate.name === handler.method || (handler.method === "*" && candidate.name === "default")));
      const { fn, wrappers } = unwrapHandler(root, handler.node ?? exported?.valueNode ?? null);
      const before: BeforeHit[] = [...proxyBefore(root, route.path), ...wrappers.map((callee): BeforeHit => ({ node: callee, fn: wrapperFunction(root, callee), label: /^[\w$.]{1,60}$/.test(callee.text()) ? callee.text() : "wrapper", scope: "route" }))];
      const method = handler.method === "*" ? "ALL" : handler.method;
      out.push({ node: fn ?? handler.exportNode, fn, kind: "http", label: `${method} ${route.path}`, method, path: route.path, site: handler.exportNode, before });
    }
  }
  if (route?.kind === "page" && route.router === "app") {
    const component = findExports(root).find((exported) => exported.name === "default");
    if (component?.functionNode) out.push({ node: component.functionNode, fn: component.functionNode, kind: "page", label: `page ${route.path}`, method: "GET", path: route.path, site: component.node, before: proxyBefore(root, route.path) });
  }
  const seen = new Set<string>();
  for (const action of findServerActions(root)) {
    seen.add(action.node.key());
    out.push({ node: action.node, fn: action.node, kind: "action", label: `action ${file}#${action.name ?? "<inline>"}`, method: "POST", site: action.node, before: proxyBefore(root, null) });
  }
  if (isServerActionModule(root)) {
    for (const exported of findExports(root)) {
      if (exported.functionNode || exported.valueNode?.kind() !== "call_expression") continue;
      const { fn, wrappers } = unwrapHandler(root, exported.valueNode);
      if (!fn || seen.has(fn.key())) continue;
      const before: BeforeHit[] = [...proxyBefore(root, null), ...wrappers.map((callee): BeforeHit => ({ node: callee, fn: wrapperFunction(root, callee), label: /^[\w$.]{1,60}$/.test(callee.text()) ? callee.text() : "wrapper", scope: "route" }))];
      out.push({ node: fn, fn, kind: "action", label: `action ${file}#${exported.name}`, method: "POST", site: exported.node, before });
    }
  }
  return out;
}

/** Next.js has no file or command sink of its own that the round-one rules report. */
function sinks(_root: SgNode): SinkHit[] {
  return [];
}

const STATUS = /status:\s*(401|403|404)\b/;

/** What a function reads that identifies the caller (`cookies()`, `headers()`, the request's own), and how it refuses. */
function guardShape(fn: SgNode): { reads: CredentialRead[]; rejects: Rejection[] } {
  const reads: CredentialRead[] = [];
  const rejects: Rejection[] = [];
  for (const call of fn.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const imported = callee ? nextImportOf(callee) : null;
    if (imported?.module === "next/headers" && imported.imported === "cookies") reads.push({ node: call, what: "cookie" });
    else if (imported?.module === "next/headers" && imported.imported === "headers") reads.push({ node: call, what: "authorization-header" });
    else if (imported?.module === "next/navigation" && /^(redirect|permanentRedirect)$/.test(imported.imported)) rejects.push({ node: call, how: "redirect" });
    else if (imported?.module === "next/navigation" && imported.imported === "unauthorized") rejects.push({ node: call, how: "status-401" });
    else if (imported?.module === "next/navigation" && imported.imported === "forbidden") rejects.push({ node: call, how: "status-403" });
    else if (imported?.module === "next/navigation" && imported.imported === "notFound") rejects.push({ node: call, how: "not-found" });
    else if (callee?.kind() === "member_expression") {
      const text = callee.text();
      const first = call.field("arguments")?.children().find((child) => child.isNamed())?.text().replace(/^["'`]|["'`]$/g, "").toLowerCase() ?? "";
      if (/\.headers\.get$/.test(text) && (first === "authorization" || /(^|-)(api-?key|token|auth)(-|$)/.test(first))) reads.push({ node: call, what: first === "authorization" ? "authorization-header" : "api-key-header" });
      else if (/\.headers\.get$/.test(text) && first === "cookie") reads.push({ node: call, what: "cookie" });
      else if (/\.cookies\.(get|has|getAll)$/.test(text)) reads.push({ node: call, what: "cookie" });
      else if (/(^|\.)(NextResponse|Response)\.(json|redirect|rewrite)$/.test(text)) {
        const status = STATUS.exec(call.text())?.[1];
        if (/\.redirect$/.test(text)) rejects.push({ node: call, how: "redirect" });
        else if (status) rejects.push({ node: call, how: status === "401" ? "status-401" : status === "403" ? "status-403" : "not-found" });
      }
    }
  }
  for (const made of fn.findAll({ rule: { kind: "new_expression" } })) {
    const status = /^(NextResponse|Response)$/.test(made.field("constructor")?.text() ?? "") ? STATUS.exec(made.text())?.[1] : null;
    if (status) rejects.push({ node: made, how: status === "401" ? "status-401" : status === "403" ? "status-403" : "not-found" });
  }
  for (const thrown of fn.findAll({ rule: { kind: "throw_statement" } })) rejects.push({ node: thrown, how: "throw" });
  return { reads, rejects };
}

/** Next.js as the security models see it: route handlers, server actions and pages, what they receive, and the proxy before them. */
export function security(): FrameworkSecurity {
  return {
    framework: OWN.library,
    library: OWN,
    sources,
    entryPoints,
    sinks,
    guardShape,
  };
}
