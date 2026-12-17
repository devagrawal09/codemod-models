// Next.js's request pipeline (next.config redirects, rewrites and headers, then proxy.ts) in front of
// TanStack Start's handler. Written by the Next.js to TanStack Start codemod; src/server.ts calls it.
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, statSync } from "node:fs";

import { hasInternalHeader, ORIGINAL_COOKIE_HEADER, PATH_PREFIX_HEADER, withoutInternalHeaders } from "./internal-headers";
import { PAGE_LOCATION_HEADER } from "./page-headers";
import { isNextResponseNext, NextFetchEvent, nextRequestHeaders, rewriteOf, toNextRequest, type NextRequest } from "./server";

export interface Header {
  key: string;
  value: string;
}
interface Has {
  type: "header" | "cookie" | "query" | "host";
  key?: string;
  value?: string;
}
interface Matchable {
  source: string;
  has?: Has[];
  missing?: Has[];
  basePath?: false;
  locale?: false;
}
export interface Redirect extends Matchable {
  destination: string;
  permanent?: boolean;
  statusCode?: number;
}
export interface Rewrite extends Matchable {
  destination: string;
}
export interface HeaderRule extends Matchable {
  headers: Header[];
}
export type Rewrites = Rewrite[] | { beforeFiles?: Rewrite[]; afterFiles?: Rewrite[]; fallback?: Rewrite[] };

/** The next.config options this pipeline still reads at runtime. */
export interface NextConfig {
  basePath?: string;
  trailingSlash?: boolean;
  skipTrailingSlashRedirect?: boolean;
  headers?: () => Promise<HeaderRule[]> | HeaderRule[];
  redirects?: () => Promise<Redirect[]> | Redirect[];
  rewrites?: () => Promise<Rewrites> | Rewrites;
  [option: string]: unknown;
}

export type Proxy = (request: NextRequest, event: NextFetchEvent) => Response | undefined | void | Promise<Response | undefined | void>;

/** A Next.js `source` pattern (`/blog/:slug`, `/:path*`, `/(.*)`) as a RegExp with named groups. */
export function compileSource(source: string): { regex: RegExp; names: string[] } {
  const names: string[] = [];
  let pattern = "";
  let i = 0;
  while (i < source.length) {
    const char = source.charAt(i);
    const match = char === ":" ? /^:([A-Za-z_][\w]*)(\([^)]*\))?([*+?])?/.exec(source.slice(i)) : null;
    if (match) {
      const all = match[0];
      const name = match[1] ?? "";
      const custom = match[2];
      const modifier = match[3];
      names.push(name);
      const body = custom ? custom.slice(1, -1) : "[^/]+?";
      if (modifier === "*" || modifier === "+") {
        // `/:path*` also matches nothing after the slash before it.
        const slash = pattern.endsWith("/") ? "/" : "";
        if (slash) pattern = pattern.slice(0, -1);
        const group = `(?:${slash}(?<${name}>${body}(?:/${body})*))`;
        pattern += modifier === "*" ? `${group}?` : group;
      } else if (modifier === "?") {
        const slash = pattern.endsWith("/") ? "/" : "";
        if (slash) pattern = pattern.slice(0, -1);
        pattern += `(?:${slash}(?<${name}>${body}))?`;
      } else {
        pattern += `(?<${name}>${body})`;
      }
      i += all.length;
    } else if (char === "(") {
      let depth = 0;
      let j = i;
      for (; j < source.length; j++) {
        if (source[j] === "(") depth++;
        else if (source[j] === ")" && --depth === 0) break;
      }
      const group = source.slice(i, j + 1);
      const next = source.charAt(j + 1);
      const modifier = /[*+?]/.test(next) ? next : "";
      pattern += group.startsWith("(?") ? `${group}${modifier}` : `(?:${group.slice(1, -1)})${modifier}`;
      i = j + 1 + modifier.length;
    } else {
      pattern += char.replace(/[.\\^$|{}[\]]/g, "\\$&");
      i++;
    }
  }
  return { regex: new RegExp(`^${pattern}/?$`), names };
}

/**
 * How TanStack's router reads a request's path (@tanstack/router-core 1.171's decodePath and decodeSegment,
 * utils.ts): every escape decodeURI decodes, except %25 and %5C, and then control characters and "<>`{}
 * escaped again. The router matches routes against this, so the proxy, next.config's rules and the page
 * checks match against it too, never the raw path.
 */
function decodeLikeRouter(path: string): string {
  const segment = (part: string) => {
    let decoded: string;
    try {
      decoded = decodeURI(part);
    } catch {
      decoded = part.replace(/%[0-9A-F]{2}/gi, (escape) => {
        try {
          return decodeURI(escape);
        } catch {
          return escape;
        }
      });
    }
    return decoded.replace(/[\x00-\x1f\x7f"<>`{}]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  };
  if (!/[%\\\x00-\x1f\x7f]/.test(path)) return path;
  let out = "";
  let cursor = 0;
  for (const match of path.matchAll(/%25|%5C/gi)) {
    out += segment(path.slice(cursor, match.index)) + match[0];
    cursor = match.index + match[0].length;
  }
  return out + segment(path.slice(cursor));
}

/**
 * A path's one spelling: an escape of a character a path never needs escaped and the router reads as itself
 * (a letter, digit, `-._~!'()*`) is that character; every other escape is in uppercase hex, as browsers send it.
 * `/%61dmin` is `/admin`, `/%c3%bcber` is `/%C3%BCber`.
 */
function canonicalSpelling(pathname: string): string {
  return pathname.replace(/%[0-9A-Fa-f]{2}/g, (escape) => {
    const char = String.fromCharCode(parseInt(escape.slice(1), 16));
    return /^[A-Za-z0-9\-._~!'()*]$/.test(char) ? char : escape.toUpperCase();
  });
}

/**
 * The one form of a request's path that everything here matches against: the path the router will match,
 * `{ path }`. A path not in its one spelling (`/%61dmin`, `/%c3%bcber`: canonicalSpelling) is first sent there,
 * `{ redirect }`, before anything runs, so proxy.ts (its matcher and its own code reading nextUrl), next.config's
 * rules and the router all see one string. A path the router would read more loosely than
 * the rules (whitespace at either end of a segment, which the server trims; a `.` or `..` segment; a
 * backslash; a broken escape) is refused, null. Routes match case-sensitively (src/router.tsx), as proxy.ts
 * matchers and next.config sources do, so `/ADMIN` is simply another path, which no route serves.
 */
export function requestPath(pathname: string): { path: string } | { redirect: string } | null {
  if (/[\\\x00-\x20\x7f-\uffff]/.test(pathname) || /%(?![0-9A-F]{2})/i.test(pathname)) return null;
  const plain = canonicalSpelling(pathname);
  if (plain !== pathname) return /^\/[/\\]/.test(plain) ? null : { redirect: plain };
  const path = decodeLikeRouter(pathname);
  const segments = path.split("/").slice(1);
  if (segments.some((segment) => /^\s|\s$/u.test(segment) || segment === "." || segment === "..")) return null;
  return { path };
}

/** A cookie's value as Next.js's cookie parser reads it: the first of that name, trimmed, unquoted, decoded. */
function cookieValue(header: string, name: string): string | undefined {
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at < 0 || part.slice(0, at).trim() !== name) continue;
    let value = part.slice(at + 1).trim();
    if (value.length > 1 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      return value.includes("%") ? decodeURIComponent(value) : value;
    } catch {
      return value;
    }
  }
  return undefined;
}

/**
 * Next.js's matchHas (next/dist/shared/lib/router/utils/prepare-destination): the params a rule's `has` and
 * `missing` give its destination, or null when they don't match. A `has` with no value matches a present,
 * non-empty value and gives it as a param named after the key's letters; one with a value is an anchored
 * regex against it (a query's last value) and gives its named groups (a host's whole match, as `host`, when it has
 * none). The host is the Host header's, without its port, lowercased.
 */
function hasParams(request: Request, url: URL, has: readonly Has[] = [], missing: readonly Has[] = []): Record<string, string> | null {
  const params: Record<string, string> = {};
  const matches = (item: Has) => {
    let key = item.key ?? "";
    let value: string | string[] | undefined;
    if (item.type === "header") {
      key = key.toLowerCase();
      value = request.headers.get(key) ?? undefined;
    } else if (item.type === "cookie") value = cookieValue(request.headers.get("cookie") ?? "", key);
    else if (item.type === "query") {
      const all = url.searchParams.getAll(key);
      value = all.length > 1 ? all : all[0];
    } else if (item.type === "host") value = ((request.headers.get("host") ?? url.host).split(":", 1)[0] ?? "").toLowerCase();
    if (!item.value && value) {
      // A repeated query key's values fill the destination as path segments (`/target/one/two`), as in Next.js.
      params[key.replace(/[^A-Za-z]/g, "")] = Array.isArray(value) ? value.join("/") : value;
      return true;
    }
    if (!value) return false;
    const found = (Array.isArray(value) ? (value[value.length - 1] ?? "") : value).match(new RegExp(`^${item.value}$`));
    if (!found) return false;
    if (found.groups) Object.assign(params, found.groups);
    else if (item.type === "host" && found[0]) params["host"] = found[0];
    return true;
  };
  return has.every(matches) && !missing.some(matches) ? params : null;
}

/**
 * A rule's source as the router reads a path: Next.js matches it against the request's path as sent, escapes and
 * all, and rules here match the path requestPath decoded, so the source's escapes are decoded the same way
 * (`/label/%E6%9D%B1` is `/label/東`). An escape of a character the pattern syntax reads stays as written.
 */
function sourceAsRouterReads(source: string): string {
  if (!source.includes("%")) return source;
  return source.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    const decoded = decodeLikeRouter(run);
    // compileSource escapes the rest of what a literal can hold.
    return /[()*+?:\\]/.test(decoded) ? run : decoded;
  });
}

/** A rule's params, by where they come from: its source (the path) and its has items. Null when it doesn't match. */
function matchRuleParts(rule: Matchable, request: Request, url: URL, pathname: string): { path: Record<string, string>; has: Record<string, string> } | null {
  const { regex } = compileSource(sourceAsRouterReads(rule.source));
  const match = regex.exec(pathname);
  if (!match) return null;
  const has = hasParams(request, url, rule.has, rule.missing);
  return has && { path: { ...match.groups }, has };
}

function matchRule(rule: Matchable, request: Request, url: URL, pathname = url.pathname): Record<string, string> | null {
  const parts = matchRuleParts(rule, request, url, pathname);
  return parts && { ...parts.path, ...parts.has };
}

/**
 * A header rule's params as Next.js fills its value (measured on 16.2): a path param as the path was sent, so what
 * the router's decoding made a space, non-ASCII or a control character is escaped again (`東` is `%E6%9D%B1`); a
 * has param (query, header, cookie) as it reads, decoded (`?name=hello+world` is `hello world`). A control
 * character in a has param is escaped too, so a value can't break the header (Next.js answers 500 there).
 */
function headerParams({ path, has }: { path: Record<string, string>; has: Record<string, string> }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(path)) out[name] = typeof value === "string" ? value.replace(/[^\x21-\x7e]+/g, (run) => encodeURIComponent(run)) : value;
  // An optional named group that took no part (`(?<prefix>a)?b` against "b") is undefined: kept as it is.
  for (const [name, value] of Object.entries(has)) out[name] = typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]+/g, (run) => encodeURIComponent(run)) : value;
  return out;
}

/** Whether a header rule's key has a param in it (`:name`), which Next.js fills from the request. */
function keyHasParam(key: string): boolean {
  return /:[A-Za-z_]/.test(key);
}

const warnedParamKeys = new Set<string>();

/**
 * One warning per rule and key, on first use, naming the rule's source and the key as written in next.config:
 * no text from the request, so nothing in it needs escaping and the set grows only with the config.
 */
function warnParamKey(source: string, key: string): void {
  const note = `${source}\n${key}`;
  if (warnedParamKeys.has(note)) return;
  warnedParamKeys.add(note);
  console.warn(`[next-to-start] next.config headers() rule for ${JSON.stringify(source)}: the header ${JSON.stringify(key)} isn't sent, because its name has a param in it (a request would choose the name). Write the name out.`);
}

function fill(destination: string, params: Record<string, string>): string {
  return destination.replace(/:([A-Za-z_]\w*)([*+?])?/g, (_all, name: string) => params[name] ?? "");
}

function stripTrailingSlashes(path: string): string {
  // Walk the suffix once rather than retrying a suffix match at each interior slash.
  let end = path.length;
  while (path.charAt(end - 1) === "/") end--;
  return path.slice(0, end);
}

/**
 * The response for a next.config redirect that matches, as Next.js sends it. A destination that
 * starts with "/" stays a path on the same origin (`Location: /login?next=1`), not an absolute URL
 * built from the request's own URL, which behind a TLS proxy is http://. Repeated slashes in it are
 * collapsed, as Next.js does, so it can't become a scheme-relative `//host`. Other destinations
 * (`https://...`) are sent as written. With `basePath`, the source is matched under it and a path
 * destination goes under it, unless the rule says `basePath: false`. The request's query is kept
 * where the destination doesn't set the same key.
 */
function redirectOf(rule: Redirect, request: Request, url: URL, basePath = "", pathname = url.pathname): Response | null {
  const base = basePath && rule.basePath !== false ? stripTrailingSlashes(basePath) : "";
  if (base && pathname !== base && !pathname.startsWith(`${base}/`)) return null;
  const params = matchRule(rule, request, url, pathname.slice(base.length) || "/");
  if (!params) return null;
  const internal = rule.destination.startsWith("/");
  const destination = internal && base ? `${base}${rule.destination === "/" ? "" : rule.destination}` : rule.destination;
  // Next.js parses the destination as a URL first, so the "?" in `/post/:slug?tab=a` starts its query.
  const [, path = "", rest = ""] = /^([^?#]*)([\s\S]*)$/.exec(destination) ?? [];
  const filled = fill(path, params) + fill(rest, params);
  // An internal destination is resolved on a fixed origin: only its path, query and hash are used.
  const target = new URL(internal ? `/${filled.replace(/^[\\/]+/, "")}` : filled, internal ? "http://n" : url);
  const own = new Set(target.searchParams.keys());
  for (const [key, value] of url.searchParams) if (!own.has(key)) target.searchParams.append(key, value);
  const location = internal ? `${target.pathname.replace(/[\\/]{2,}/g, "/")}${target.search}${target.hash}` : target.toString();
  const status = rule.statusCode ?? (rule.permanent ? 308 : 307);
  const headers = new Headers({ location });
  if (status === 308) headers.set("refresh", `0;url=${location}`);
  return new Response(location, { status, headers });
}

function rewriteList(rewrites: Rewrites | undefined, phase: "beforeFiles" | "afterFiles"): Rewrite[] {
  if (!rewrites) return [];
  if (Array.isArray(rewrites)) return phase === "afterFiles" ? rewrites : [];
  return rewrites[phase] ?? [];
}

function withHeaders(response: Response, headers: Headers, preferResponse = false): Response {
  if (![...headers.keys()].length) return response;
  const merged = new Headers(response.headers);
  for (const [key, value] of headers) {
    if (key === "set-cookie") merged.append(key, value);
    else if (!preferResponse || !merged.has(key)) merged.set(key, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
}

/** Next's request router, not NextResponse.redirect itself, rewrites proxy redirects at the wire. */
function proxyRedirect(response: Response, requestUrl: URL): Response {
  const location = response.headers.get("location");
  if (!location || ![301, 302, 303, 307, 308].includes(response.status)) return response;
  let target: URL;
  try {
    target = new URL(location, requestUrl);
  } catch {
    return response;
  }
  // A path starting with // must not be reinterpreted by the client as a different origin.
  const destination = target.origin === requestUrl.origin && !target.pathname.startsWith("//")
    ? `${target.pathname}${target.search}${target.hash}`
    : target.href;
  const headers = new Headers(response.headers);
  headers.set("location", destination);
  headers.delete("content-length");
  if (response.status === 308) headers.set("refresh", `0;url=${destination}`);
  // Bytes don't add Fetch's implicit text/plain content type; Next writes the URL with res.end().
  return new Response(new TextEncoder().encode(destination), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// support/path-prefix.ts reads this; it runs in the browser too, so it can't import this module.
const PATH_PREFIX_COOKIE = "__next_path_prefix";

/** The prefix a rewrite puts in front of the whole path (`/polls` -> `/en/polls`), or null. */
function prefixOf(url: URL, target: URL): string | null {
  if (target.origin !== url.origin) return null;
  const rest = url.pathname === "/" ? "" : url.pathname;
  // "/" may become "/en/".
  const pathname = rest === "" ? target.pathname.replace(/\/$/, "") : target.pathname;
  if (target.search !== url.search || !pathname.endsWith(rest)) return null;
  const prefix = pathname.slice(0, pathname.length - rest.length);
  return /^\/[^/]/.test(prefix) && !prefix.endsWith("/") ? prefix : null;
}

/** Hands a page request's prefix to the browser's router (support/path-prefix.ts), or clears an old one. */
function rememberPrefix(request: Request, prefix: string | null, headers: Headers): void {
  if (request.method !== "GET" || !request.headers.get("accept")?.includes("text/html")) return;
  const old = new RegExp(`(?:^|; )${PATH_PREFIX_COOKIE}=`).test(request.headers.get("cookie") ?? "");
  if (prefix) headers.append("set-cookie", `${PATH_PREFIX_COOKIE}=${encodeURIComponent(prefix)}; Path=/; SameSite=Lax`);
  else if (old) headers.append("set-cookie", `${PATH_PREFIX_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
}

/**
 * The path next.config's header sources are matched against: without the basePath, which Next.js puts in front of
 * them (a rule with `basePath: false` aside). Null outside the basePath.
 */
function insideBase(path: string, basePath: string | undefined): string | null {
  if (!basePath) return path;
  if (path === basePath) return "/";
  return path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : null;
}

export type ProxyMatcher = string | Matchable;
const proxyMatchersByConfig = new WeakMap<Pipeline, { regex: RegExp; rule: Matchable }[] | null>();

/** The same path predicate for the request pipeline and the static asset inventory. */
export function proxyCoversPath(pipeline: Pipeline, pathname: string, request?: Request): boolean {
  if (!pipeline.proxy) return false;
  const local = withoutBase(pathname, pipeline.config.basePath ?? "");
  if (local === null) return false;
  let matchers = proxyMatchersByConfig.get(pipeline);
  if (matchers === undefined) {
    const matcher = pipeline.matcher;
    matchers = matcher ? (Array.isArray(matcher) ? matcher : [matcher]).map(value => {
      const rule = typeof value === "string" ? { source: value } : value;
      return { rule, regex: compileSource(rule.source).regex };
    }) : null;
    proxyMatchersByConfig.set(pipeline, matchers);
  }
  const url = request && new URL(request.url);
  // has and missing as Next.js's middleware matcher reads them: its matchHas, as next.config's rules do.
  return matchers === null || matchers.some(({ rule, regex }) => regex.test(local) && (!request || !url ||
    hasParams(request, url, rule.has, rule.missing) !== null));
}

function requestForProxy(request: Request, basePath?: string): NextRequest {
  const next = toNextRequest(request);
  if (basePath) {
    next.nextUrl.basePath = basePath;
    next.nextUrl.pathname = withoutBase(next.nextUrl.pathname, basePath) ?? next.nextUrl.pathname;
  }
  return next;
}

export function outsideBasePath(pathname: string, basePath?: string): boolean {
  return Boolean(basePath && pathname !== basePath && !pathname.startsWith(`${basePath}/`));
}

function outsideMountResponse() {
  return new Response(
    '<!doctype html><html><head><meta name="robots" content="noindex"><title>404: This page could not be found.</title></head><body><h1>404</h1><h2>This page could not be found.</h2></body></html>',
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

/** The canonical 308 location, without changing the request's raw query spelling. */
export function basePathSlashLocation(
  url: URL,
  { basePath, trailingSlash, skipTrailingSlashRedirect }: Pick<NextConfig, "basePath" | "trailingSlash" | "skipTrailingSlashRedirect">,
  isDataRequest = false,
): string | null {
  if (!basePath || skipTrailingSlashRedirect) return null;
  const path = url.pathname;
  const localPath = path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : path;
  const wellKnown = localPath === "/.well-known" || localPath.startsWith("/.well-known/");
  const hasSlash = path.endsWith("/");
  const dottedSegment = path.slice(path.lastIndexOf("/") + 1).includes(".");
  let target: string;
  if (trailingSlash && !wellKnown && (path === basePath || (!hasSlash && !dottedSegment))) {
    target = `${path}/`;
  } else if (hasSlash && path !== "/") {
    const bare = stripTrailingSlashes(path);
    if (trailingSlash && (wellKnown || isDataRequest || !/\.\w+$/.test(bare))) return null;
    target = bare;
  } else {
    return null;
  }
  return target.replace(/^\/+/, "/") + url.search;
}

export async function runNextPipeline(
  request: Request,
  pipeline: Pipeline,
  handle: (request: Request) => Promise<Response> | Response,
  staticRewrites: readonly string[] = [],
): Promise<Response> {
  const { config, proxy } = pipeline;
  const url = new URL(request.url);
  // Every request enters here (the server entry, the static proxy, the basePath guard; vite dev through the
  // same server entry), and nothing before this uses the pipeline's internal headers. Next.js strips its internal headers
  // (x-middleware-*) from every incoming request; the pipeline's own (internal-headers.ts: the prefix the router
  // matches under, the pages API's original cookies) go the same way, so a client can't set what proxy.ts or the
  // pipeline would. What the app's own proxy.ts sets later still reaches the page. Only where the request enters:
  // a run for a rewrite's target (staticRewrites) carries the headers this pipeline set, which are its own.
  const functionCall = url.pathname.startsWith(process.env.TSS_SERVER_FN_BASE ?? "/_serverFn/");
  // The page hint (PAGE_LOCATION_HEADER) belongs to server function calls, where pageChecks reads it as a claim
  // to check; no other request has one.
  if (staticRewrites.length === 0 && (hasInternalHeader(request.headers) || (!functionCall && request.headers.has(PAGE_LOCATION_HEADER))))
    request = new Request(request.url, {
      method: request.method,
      headers: withoutHint(withoutInternalHeaders(request.headers), !functionCall),
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      signal: request.signal,
      duplex: "half",
    } as RequestInit);
  // Start's server function calls go to a fixed path; the page they load for is in a header.
  if (functionCall) return serverFunctionCall(request, pipeline, handle);
  // The path the router will match, which every rule below matches too (requestPath). A path not in its one
  // spelling gets ONE 308, here, before anything else runs: to its one spelling, to a public file's own path when
  // it names one (the asset index's canonicalPathOf), and with the basePath and trailingSlash policy applied, so a
  // request never takes two redirects to get where it's going.
  const form = requestPath(url.pathname);
  if (!form) return outsideMountResponse();
  const spelled = "redirect" in form ? form.redirect : url.pathname;
  const assetPath = request.method === "GET" || request.method === "HEAD" ? shared.__nextToStartPublicAssets?.canonicalPathOf?.(spelled) : undefined;
  if ("redirect" in form || (assetPath !== undefined && assetPath !== url.pathname)) {
    const target = new URL(`${assetPath ?? spelled}${url.search}`, url);
    const location = basePathSlashLocation(target, config, request.headers.has("x-nextjs-data")) ?? `${target.pathname}${target.search}`;
    // One hop, never a loop: where it points must itself be final (its one spelling, the file's own path).
    const finalPath = new URL(location, url).pathname;
    const final = requestPath(finalPath);
    const again = shared.__nextToStartPublicAssets?.canonicalPathOf?.(finalPath);
    if (!final || "redirect" in final || (again !== undefined && again !== finalPath)) return outsideMountResponse();
    return new Response(new TextEncoder().encode(location), { status: 308, headers: { location, refresh: `0;url=${location}` } });
  }
  const { path } = form;
  const responseHeaders = new Headers();
  for (const rule of (await config.headers?.()) ?? []) {
    const source = rule.basePath === false ? path : insideBase(path, config.basePath);
    const parts = source === null ? null : matchRuleParts(rule, request, url, source);
    const params = parts && headerParams(parts);
    if (params)
      for (const { key, value } of rule.headers) {
        // A key with a param in it (`x-:name`) would let a request choose the header's name (Next.js fills it):
        // that header isn't sent, the rule's others are.
        if (keyHasParam(key)) warnParamKey(rule.source, key);
        else responseHeaders.set(key, fill(value, params));
      }
  }

  const location = basePathSlashLocation(url, config, request.headers.has("x-nextjs-data"));
  if (location !== null) {
    return withHeaders(new Response(new TextEncoder().encode(location), { status: 308, headers: {
      location, refresh: `0;url=${location}`,
    } }), responseHeaders);
  }

  for (const rule of (await config.redirects?.()) ?? []) {
    const redirect = redirectOf(rule, request, url, config.basePath, path);
    if (redirect) return withHeaders(redirect, responseHeaders);
  }

  if (outsideBasePath(path, config.basePath)) return withHeaders(outsideMountResponse(), responseHeaders);

  const rewrites = await config.rewrites?.();
  let current = request;
  const serveAsset = async (candidate: Request) => {
    const assets = shared.__nextToStartPublicAssets;
    if (!assets || (candidate.method !== "GET" && candidate.method !== "HEAD")) return;
    const target = new URL(candidate.url);
    if (target.origin !== url.origin || !assets.has(target.pathname)) return;
    // The asset's path as the router and the proxy's matcher read it (requestPath), never the raw spelling.
    const targetForm = requestPath(target.pathname);
    if (!targetForm || !("path" in targetForm)) return withHeaders(new Response(null, { status: 404 }), responseHeaders);
    const targetPath = targetForm.path;
    if (assets.needsProxy(target.pathname) && !proxyCoversPath(pipeline, targetPath))
      return withHeaders(new Response(null, { status: 404 }), responseHeaders);
    // A covered file asked for by another spelling than its own (`/%61dmin/report.txt`): proxy.ts ran on
    // that spelling, and its own code may not have recognized it. Never served.
    if (assets.needsProxy(target.pathname) && assets.canonical && !assets.canonical(target.pathname)) {
      const location = assets.canonicalLocation?.(target.pathname + target.search);
      return withHeaders(new Response(null, location ? { status: 308, headers: { location } } : { status: 404 }), responseHeaders);
    }
    if (target.href !== url.href && proxyCoversPath(pipeline, targetPath, candidate)) {
      if (staticRewrites.length >= 5 || staticRewrites.includes(target.href))
        return withHeaders(new Response(null, { status: 508 }), responseHeaders);
      // Next resolves a matched public rewrite destination under its own policy.
      // Preserve the source's headers, but let the destination's headers win.
      const resolved = await runNextPipeline(candidate, pipeline, handle, [...staticRewrites, url.href]);
      return withHeaders(resolved, responseHeaders, true);
    }
    const response = await assets.serve(candidate);
    return response ? withHeaders(response, responseHeaders) : undefined;
  };
  // request's path is in its one spelling here (requestPath sent any other there first), so proxy.ts reads the
  // string the router matches; its matcher tests the decoded path without the basePath, and nextUrl.pathname leaves
  // the basePath out, as in Next.js.
  if (proxy && proxyCoversPath(pipeline, path, request)) {
    const result = await proxy(requestForProxy(request, config.basePath), new NextFetchEvent(request));
    if (result) {
      const rewrite = rewriteOf(result);
      if (isNextResponseNext(result) || rewrite) {
        const passed = new Headers(nextRequestHeaders.get(result) ?? request.headers);
        // Cookies the proxy set are the route's to read in the same request, as under Next.js.
        const set = result.headers.getSetCookie().map((line) => line.split(";")[0] ?? "").filter((pair) => pair.includes("="));
        if (set.length) {
          // Pages API routes don't see the cookies proxy.ts set, only the request's (src/start/pages-api.ts restores them).
          passed.set(ORIGINAL_COOKIE_HEADER, passed.get("cookie") ?? "");
          const cookies = new Map((passed.get("cookie") ?? "").split(";").map((p) => p.trim()).filter(Boolean).map((p) => [p.slice(0, p.indexOf("=")), p] as const));
          for (const pair of set) cookies.set(pair.slice(0, pair.indexOf("=")), pair);
          passed.set("cookie", [...cookies.values()].join("; "));
        }
        let target = rewrite ? new URL(rewrite, url) : url;
        const prefix = rewrite ? prefixOf(url, target) : null;
        // A rewrite under a prefix keeps the request's URL: the router adds the prefix itself
        // (support/path-prefix.ts), so the page it renders and the browser agree on the URL.
        if (prefix) {
          passed.set(PATH_PREFIX_HEADER, prefix);
          target = url;
        }
        rememberPrefix(request, prefix, responseHeaders);
        current = new Request(target, { method: request.method, headers: passed, body: request.body, duplex: "half" } as RequestInit);
        for (const [key, value] of result.headers) {
          if (key === "set-cookie") responseHeaders.append(key, value);
          else if (!key.startsWith("x-middleware-")) responseHeaders.set(key, value);
        }
        if (prefix && rewrite && shared.__nextToStartPublicAssets) {
          const asset = await serveAsset(new Request(new URL(rewrite, url), current));
          if (asset) return asset;
        }
      } else {
        return withHeaders(proxyRedirect(result, url), responseHeaders);
      }
    }
  }

  for (const phase of ["beforeFiles", "afterFiles"] as const) {
    if (phase === "afterFiles" && shared.__nextToStartPublicAssets) {
      const asset = await serveAsset(current);
      if (asset) return asset;
    }
    for (const rule of rewriteList(rewrites, phase)) {
      const currentUrl = new URL(current.url);
      const currentPath = requestPath(currentUrl.pathname);
      if (!currentPath || !("path" in currentPath)) return withHeaders(outsideMountResponse(), responseHeaders);
      const params = matchRule(rule, current, currentUrl, currentPath.path);
      if (!params) continue;
      const target = new URL(fill(rule.destination, params), url);
      if (target.origin !== url.origin) return withHeaders(await fetch(new Request(target, current)), responseHeaders);
      current = new Request(target, current);
      break;
    }
  }
  // The Router represents its internal "/" as "<base>/". Adapt only the
  // request handed to Start, after Next-style headers, redirects and proxy.
  const startUrl = new URL(current.url);
  if (config.basePath && startUrl.pathname === config.basePath) {
    startUrl.pathname += "/";
    current = new Request(startUrl, current);
  }
  return withHeaders(await handle(current), responseHeaders);
}


export type Pipeline = { config: NextConfig; proxy?: Proxy | undefined; matcher?: ProxyMatcher | ProxyMatcher[] | undefined };

// Shared through globalThis: the function middleware that reads them (src/start/next-page-request.ts)
// may run in another bundle of the server than src/server.ts.
const shared = globalThis as typeof globalThis & {
  __nextToStartPipeline?: Pipeline;
  __nextToStartPageHeaders?: AsyncLocalStorage<Headers>;
  __nextToStartPublicAssets?: {
    has(pathname: string): boolean;
    needsProxy(pathname: string): boolean;
    /** Whether the pathname spells its file canonically; a covered file by any other spelling is a 404. */
    canonical?(pathname: string): boolean;
    /** The canonical path (and query) a non-canonical spelling of a covered file is redirected to, or null. */
    canonicalLocation?(pathAndQuery: string): string | null;
    /**
     * The public file's own path (base included, uppercase-hex escapes) when `pathname` names a public file
     * by any other spelling; undefined when it already is that spelling or names no public file. For the
     * request pipeline's canonical step (one 308 for any wrong spelling of a path).
     */
    canonicalPathOf?(pathname: string): string | undefined;
    serve(request: Request): Promise<Response | undefined>;
  };
  __nextToStartPublicContinuations?: WeakSet<Request>;
};
const pageHeaders = (shared.__nextToStartPageHeaders ??= new AsyncLocalStorage<Headers>());

export function bindPublicAssets(assets: NonNullable<typeof shared.__nextToStartPublicAssets>): void {
  shared.__nextToStartPublicAssets = assets;
}

export function continuePublicRequest(request: Request, handle: (request: Request) => Promise<Response> | Response) {
  const requests = (shared.__nextToStartPublicContinuations ??= new WeakSet<Request>());
  requests.add(request);
  return handle(request);
}

export function isPublicContinuation(request: Request): boolean {
  // Mark the actual Request only. Neither client headers nor a new Request for
  // the same URL can convince the server entry that it has already run policy.
  return shared.__nextToStartPublicContinuations?.delete(request) ?? false;
}

/**
 * A server function call goes to Start as it came; what Next.js ran for the page (next.config's
 * redirects, proxy.ts) runs in the function middleware, which knows the function's route
 * (pageChecks). The page location the browser sends is only a hint there, never the authority.
 */
export async function serverFunctionCall(
  request: Request,
  pipeline: Pipeline,
  handle: (request: Request) => Promise<Response> | Response,
): Promise<Response> {
  shared.__nextToStartPipeline = pipeline;
  const response = await handle(request);
  // A function id the server doesn't have: Start answers 500; Next.js answers an unknown action 404.
  const reply = response.status === 500 && /Server function info not found for /.test(await response.clone().text().catch(() => ""))
    ? new Response("Server function not found", { status: 404, headers: { "content-type": "text/plain" } })
    : response;
  // Only RPC replies, including refusals and redirects. Like live HTML, give them a private
  // default without changing an explicit policy or touching route handlers and public assets.
  if (reply.headers.has("Cache-Control")) return reply;
  return withHeaders(reply, new Headers({ "Cache-Control": "private, no-store" }));
}

/** The decoded path segments of `pathname`, or null when one hides a `/` or `\` (an encoded `//host`). */
function pathSegments(pathname: string): string[] | null {
  const raw = pathname.split("/").slice(1);
  if (raw.at(-1) === "") raw.pop();
  try {
    const decoded = raw.map((segment) => decodeURIComponent(segment));
    return decoded.some((segment) => /[/\\]/.test(segment)) ? null : decoded;
  } catch {
    return null;
  }
}

/**
 * The browser's page location as a URL of this origin, or null: it must be a local path (not `//host`
 * or `/\host`, no control characters), parse to this very origin without credentials, and hide no
 * `/` or `\` in an encoded segment.
 */
/** A backslash, a C0 control character or DEL (as code points, not a regex of control characters). */
const isControlOrBackslash = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return char === "\\" || code <= 0x1f || code === 0x7f;
};

export function localPage(hint: string | null | undefined, origin: string): URL | null {
  if (!hint || !hint.startsWith("/") || /^\/[/\\]/.test(hint) || [...hint].some(isControlOrBackslash)) return null;
  let url: URL;
  try {
    url = new URL(hint, origin);
  } catch {
    return null;
  }
  const form = requestPath(url.pathname);
  if (url.origin !== origin || url.username || url.password || !form || !("path" in form) || !pathSegments(url.pathname)) return null;
  url.hash = "";
  return url;
}

function stringParams(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export type PageChecks = {
  /** `<status> <location>` or `reload <path>`: the page's redirect, which the router follows. */
  redirect: string | null;
  /** What headers() reports in the function: the call's headers without the ones a client mustn't set, plus what proxy.ts passed on. */
  headers: Headers;
  /** What proxy.ts set on its response (cookies), for the call's answer. */
  responseHeaders: Headers;
};

/** Which pages include each server action, from the build (or the dev server): src/start/server-function-pages.ts. */
export interface ServerFunctionPages {
  /** Route file -> the route id its createFileRoute() names. */
  routes: Readonly<Record<string, string>>;
  /** `<file>#<export>` of each server action -> the route files whose modules include it. */
  actions: Readonly<Record<string, readonly string[]>>;
  /** Files under the routes directory the router ignores -> the route files that import them. */
  helpers?: Readonly<Record<string, readonly string[]>>;
  /** The router's ignore rules, as the build read them. */
  ignore?: { prefix: string; pattern: string | null };
  /** Which version of the plugin wrote it (server-function-pages.ts). */
  protocol?: string;
  /** The build that wrote it. */
  stamp?: string;
}

let devPages: { file: string; modified: number; pages: ServerFunctionPages | null } | null = null;

/** The build's map (set at startup by server-function-pages-runtime.ts), or `vite dev`'s live one, or null. */
export function serverFunctionPages(): ServerFunctionPages | null {
  const built = (globalThis as { __nextToStartServerFunctionPages?: ServerFunctionPages }).__nextToStartServerFunctionPages;
  if (built) return built;
  const file = process.env.NEXT_TO_START_SERVER_FUNCTION_PAGES;
  if (!file) {
    // Once in development; on every call in production, where it means every server action is refused.
    if (!missingMapLogged || (import.meta as { env?: { PROD?: boolean } }).env?.PROD === true) {
      missingMapLogged = true;
      console.error(
        "[next-to-start] this server has no map of which pages include each server action (the build hands it over through src/start/server-function-pages-runtime.ts, a Nitro plugin): every server action and route function call is refused",
      );
    }
    return null;
  }
  try {
    // Read again only when the dev server has rewritten it.
    const modified = statSync(file).mtimeMs;
    if (devPages?.file !== file || devPages.modified !== modified)
      devPages = { file, modified, pages: JSON.parse(readFileSync(file, "utf8")) as ServerFunctionPages };
    return devPages.pages;
  } catch {
    return null;
  }
}

let missingMapLogged = false;

const REFUSAL = Symbol.for("next-to-start.refusal");
const refusalsLogged = new Set<string>();

/**
 * A refused call. The client gets a plain message (Next.js's own for an action it doesn't know); why it was
 * refused stays on the server, in its log, and under a symbol key, which the error's serialization skips.
 */
function refuse(kind: "action" | "function", detail: string): Error {
  const error = new Error(kind === "action" ? "Server action not found" : "This request isn't allowed from the page it came from");
  Object.defineProperty(error, REFUSAL, { value: detail });
  if (!refusalsLogged.has(detail) && refusalsLogged.size < 1000) {
    refusalsLogged.add(detail);
    console.warn(`[next-to-start] refused a server function call: ${detail}`);
  }
  return error;
}

/** Why pageChecks refused a call (its server-side detail), for logs and tests. */
export function refusalDetail(error: unknown): string | undefined {
  return error instanceof Error ? ((error as unknown as Record<symbol, unknown>)[REFUSAL] as string | undefined) : undefined;
}

/** Whether serverAction() made a server action of the server function with this id (src/start/actions.ts). */
function isAction(id: string | undefined): boolean {
  return Boolean(id && (globalThis as { __nextToStartActionIds?: Set<string> }).__nextToStartActionIds?.has(id));
}

/** What pageChecks asks of the app's router (src/router.tsx's getRouter()): the match the app renders with. */
export interface RouteMatcher {
  getMatchedRoutes(pathname: string): readonly [ReadonlyArray<{ id: string }>, Record<string, string>, { id: string } | undefined];
  routesById: Record<string, { fullPath: string; children?: unknown; options?: { staticData?: { nextToStartNoPage?: boolean } } }>;
  buildLocation(options: { to: string; params: Record<string, string> }): { pathname: string };
}

/**
 * The routes (ids, root first) that render the page at `pathname` and their params, when the router matches
 * it exactly to a page. A layout the router can match on its own (one with a path), and the index the
 * migration writes under a layout with no page (staticData.nextToStartNoPage), aren't pages: Next.js
 * answers 404 for a layout's URL with no page there.
 */
export function exactMatch(router: RouteMatcher, pathname: string): { ids: string[]; params: Record<string, string>; found: string } | null {
  let matched: ReturnType<RouteMatcher["getMatchedRoutes"]>;
  try {
    matched = router.getMatchedRoutes(pathname);
  } catch {
    return null;
  }
  const [branch, params, found] = matched;
  // `**` marks the router's fuzzy fallback: no route serves this URL.
  const route = found && router.routesById[found.id];
  // The index the migration writes under a layout with no page there only throws notFound().
  if (!found || "**" in params || route?.children || route?.options?.staticData?.nextToStartNoPage) return null;
  return { ids: branch.map((route) => route.id), params, found: found.id };
}

/**
 * The URL the router builds for a match: the policy runs for this, never for the URL as the client spelled
 * it, so a loose match (`/ADMIN`, `/%61dmin`) is checked as the path that was matched. Null if it can't
 * be rebuilt to the same route.
 */
function canonicalPath(router: RouteMatcher, match: { found: string; params: Record<string, string> }, origin: string): string | null {
  const route = router.routesById[match.found];
  if (!route) return null;
  let pathname: string;
  try {
    pathname = new URL(router.buildLocation({ to: route.fullPath, params: match.params }).pathname, origin).pathname;
  } catch {
    return null;
  }
  const again = exactMatch(router, pathname);
  return again?.found === match.found && agrees(again.params, match.params) ? pathname : null;
}

/** TanStack Router's id for the root route (src/routes/__root.tsx). */
const ROOT_ROUTE_ID = "__root__";

/** Whether `file` (relative to the app, as serverFnMeta names it) is a route file: its functions are route functions, map or not. */
const isRouteFile = (file: string | undefined) => Boolean(file && /^src\/routes\/.+\.[cm]?[jt]sx?$/.test(file) && !/routeTree\.gen\./.test(file));

/** Whether the router ignores this file under src/routes (a colocated `-data.ts`), by the rules in the build's map. */
function ignoredRouteFile(file: string, pages: ServerFunctionPages | null): boolean {
  const ignore = pages?.ignore;
  if (!ignore) return false;
  return file.slice("src/routes/".length).split("/").some((part) => (ignore.prefix !== "" && part.startsWith(ignore.prefix)) || (ignore.pattern !== null && new RegExp(ignore.pattern).test(part)));
}

/** Whether the params a match found are the call's (`*` is the router's alias of `_splat`). */
function agrees(found: Record<string, string>, params: Record<string, string>): boolean {
  return Object.entries(found).every(([name, value]) => name === "*" || params[name] === value);
}

/** The params a route's own path declares, as the router names them: `$name`, `{$name}`, `{-$name}`, and `$` (`_splat`). */
function declaredParams(fullPath: string): string[] {
  return fullPath.split("/").flatMap((part) => {
    if (part === "$") return ["_splat"];
    const braced = [...part.matchAll(/\{-?\$([^}]+)\}/g)].map((m) => m[1] ?? "");
    if (braced.length) return braced;
    return part.startsWith("$") ? [part.slice(1)] : [];
  });
}

/**
 * Whether a route function's call is for this match: the params its own route declares have the match's values. A
 * layout above the page, or the root, declares fewer than the page (none, for the root); the page's other params
 * aren't its to disagree about, and it never reads them (its loader gets only its own: nextParams, paramsExpression).
 */
function ownParamsAgree(route: { fullPath: string } | undefined, found: Record<string, string>, params: Record<string, string>): boolean {
  return route !== undefined && declaredParams(route.fullPath).every((name) => params[name] === found[name]);
}

const withoutBase = (pathname: string, basePath: string) =>
  !basePath ? pathname : pathname === basePath ? "/" : pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : null;

/**
 * The call's headers without what a client mustn't decide on a server function call: the page hint,
 * `x-middleware-*` (Next.js's internal headers, which runNextPipeline also drops from every request) and
 * `x-pathname`, which proxy.ts sets for the page.
 */
function trustedHeaders(from: Headers): Headers {
  const headers = withoutInternalHeaders(from);
  headers.delete(PAGE_LOCATION_HEADER);
  headers.delete("x-pathname");
  return headers;
}

/** `from` without the pipeline's internal headers (src/start/next/internal-headers.ts), which no client may send. */
export { withoutInternalHeaders };

/** `headers` without the page hint, when `drop`. */
function withoutHint(headers: Headers, drop: boolean): Headers {
  if (drop) headers.delete(PAGE_LOCATION_HEADER);
  return headers;
}

/**
 * Under Next.js a client navigation requests the page itself, so next.config's redirects and proxy.ts
 * run for the page's URL and headers() (with what proxy.ts adds, `x-pathname` say) describes it; and a
 * server action is posted to a page URL the client chooses, but runs only if that page includes it
 * (Next.js's action manifest), under that page's proxy rules.
 *
 * The app's router (`router`) says which routes a URL is, as it does when it renders:
 * - A server action (serverAction() marks it; the build's map, server-function-pages.ts, lists the routes
 *   whose modules include it) runs only for a page the browser names that the router matches exactly to
 *   routes including it, with that page's redirects and proxy.ts and the call's method, as when Next.js
 *   gets the action posted to that page; otherwise the call fails, as Next.js answers an action that page
 *   doesn't have. An action the map doesn't list, or any action without the map, never runs.
 * - A server function a route file defines (its loader or guard) gets them for the page the browser is
 *   loading, when the router matches that URL exactly to routes that include this one, with the call's
 *   params: a URL this function serves, as the URL Next.js would have been asked for. A layout's function
 *   needs that page (its data comes only with a page under it); a page's function otherwise gets its own
 *   URL, built from the call's params, which must come back (as the URL parser reads it) to that same
 *   route with the same params, or the call fails.
 * - Any other server function runs proxy.ts for its own URL.
 */
export async function pageChecks(
  request: Request,
  fn: { id?: string | undefined; filename?: string | undefined; name?: string | undefined; params?: unknown; router?: RouteMatcher | null | undefined },
): Promise<PageChecks> {
  const headers = trustedHeaders(request.headers);
  const call = new URL(request.url);
  const pipeline = shared.__nextToStartPipeline;
  const basePath = pipeline?.config.basePath ?? "";
  const pages = serverFunctionPages();
  const router = fn.router ?? null;
  const hinted = localPage(request.headers.get(PAGE_LOCATION_HEADER), call.origin);
  const hintedBare = hinted && withoutBase(hinted.pathname, basePath);
  const hintedMatch = hintedBare && router ? exactMatch(router, hintedBare) : null;
  // The page the browser names, as the router rebuilds its match (with the client's search string).
  const hintedPath = hinted && hintedMatch && router ? canonicalPath(router, hintedMatch, call.origin) : null;
  const hintedPage = hinted && hintedPath !== null ? new URL(basePath + (hintedPath === "/" && basePath ? "" : hintedPath) + hinted.search, call.origin) : null;
  // A URL of this app that no page matches renders the root layout and the not-found UI, as under Next.js:
  // the root layout's actions are called from it too (a header, a user menu). They run there for that URL,
  // under proxy.ts; nothing else does.
  const notFoundPage = hinted && hintedBare !== null && router && !hintedMatch ? hinted : null;
  const callerPage = hintedPage ?? notFoundPage;
  const branch = hintedMatch?.ids ?? (notFoundPage ? [ROOT_ROUTE_ID] : []);
  const pageFiles = new Set(Object.entries(pages?.routes ?? {}).filter(([, id]) => branch.includes(id)).map(([file]) => file));
  const why = (what: string) =>
    pages
      ? `${what} isn't part of the page this call came from (${callerPage?.pathname ?? "no page"}): import it from that page or a layout above it`
      : `${what} can't be checked: this server has no map of which pages include each server action`;
  // Under src/routes: a route file, or (by the router's ignore rules) a helper module next to the routes.
  // Without the map neither can be told apart nor checked, and both are refused.
  const helper = isRouteFile(fn.filename) && fn.filename !== undefined && ignoredRouteFile(fn.filename, pages);
  // A route file by its directory, or because the build's map lists it (routes kept somewhere else).
  const routeFile = (isRouteFile(fn.filename) && !helper) || Boolean(fn.filename && pages?.routes?.[fn.filename]);
  const routeId = routeFile && fn.filename ? pages?.routes?.[fn.filename] : undefined;
  const action = isAction(fn.id) ? `${fn.filename ?? ""}#${fn.name ?? ""}` : null;
  let page = call;
  if (action) {
    const includedBy = pages?.actions?.[action];
    if (!callerPage || !includedBy?.some((file) => pageFiles.has(file))) throw refuse("action", why(action));
    page = callerPage;
  } else if (helper) {
    // A server function in a module the router ignores runs only for a page whose routes import it, as an action does.
    const importedBy = pages?.helpers?.[fn.filename ?? ""];
    if (!callerPage || !importedBy?.some((file) => pageFiles.has(file))) throw refuse("action", why(fn.filename ?? "a server function"));
    page = callerPage;
  } else if (routeFile) {
    // A route file's function: refused, not let through as an ordinary one, when its route can't be known.
    if (!routeId) throw refuse("function", `${fn.filename} has no route id in the build's map of routes, so its call can't be checked`);
    if (!router) throw refuse("function", `the app's router isn't available to check a call of ${fn.filename}`);
    const params = stringParams(fn.params);
    // The page under this route, with the params this route declares agreeing (the root and a layout declare fewer
    // than the page: the root's loadDocumentAttributes() on a navigation to /groups/<id>, say).
    if (hintedPage && hintedMatch?.ids.includes(routeId) && ownParamsAgree(router.routesById[routeId], hintedMatch.params, params)) page = hintedPage;
    // A URL of this app no page matches renders the root layout around the 404, as under Next.js (only the root:
    // every other layout throws the root's not-found before it loads, src/start/no-page.ts). So the root route's
    // own functions run there (its loader, and the <html> attributes its beforeLoad asks for on each navigation),
    // for that URL, under proxy.ts, as the root layout's actions do; nothing deeper does.
    else if (notFoundPage && routeId === ROOT_ROUTE_ID) page = notFoundPage;
    // A layout's data comes only with a page under it, as under Next.js: without one, nothing.
    else if (router.routesById[routeId]?.children) throw refuse("function", `${fn.filename} isn't part of the page this call came from`);
    else {
      const route = router.routesById[routeId];
      let own: string | null = null;
      try {
        // Read as the URL parser reads it (`..` and `.` resolved): that is the URL the checks run for.
        own = route ? new URL(router.buildLocation({ to: route.fullPath, params }).pathname, call.origin).pathname : null;
      } catch {
        own = null;
      }
      const again = own === null ? null : exactMatch(router, own);
      if (own === null || !again?.ids.includes(routeId) || !agrees(again.params, params))
        throw refuse("function", `the call's params don't name a URL of ${fn.filename}`);
      page = new URL(basePath + (own === "/" && basePath ? "" : own), call.origin);
    }
  }
  const none: PageChecks = { redirect: null, headers, responseHeaders: new Headers() };
  if (!pipeline) return none;
  const { config, proxy } = pipeline;
  const pageRequest = new Request(page, { method: request.method, headers });
  // What the router matches for the page, as the pipeline matches it (requestPath); a path it would send
  // elsewhere or refuse can't be served, so the call isn't either.
  const pageForm = requestPath(page.pathname);
  if (!pageForm || !("path" in pageForm)) throw refuse("function", `no page is served at ${page.pathname}`);
  const pagePath = pageForm.path;
  if (page !== call) {
    for (const rule of (await config.redirects?.()) ?? []) {
      const redirect = redirectOf(rule, pageRequest, page, config.basePath, pagePath);
      const location = redirect && proxyRedirect(redirect, page).headers.get("location");
      if (redirect && location) return { ...none, redirect: `${redirect.status} ${location}` };
    }
  }
  if (!proxy || !pipeline || !proxyCoversPath(pipeline, pagePath, pageRequest)) return none;
  const result = await proxy(requestForProxy(pageRequest, basePath), new NextFetchEvent(pageRequest));
  if (!result) return none;
  const rewrite = rewriteOf(result);
  if (!isNextResponseNext(result) && rewrite) {
    // Navigation still loads the rewritten document. A same-page rewrite
    // (usually query-only) can pass overrides to an already-approved action,
    // but must not change the page used to decide whether the action may run.
    if (routeId) return { ...none, redirect: `reload ${page.pathname}${page.search}` };
    const target = new URL(rewrite, page);
    if (target.origin !== page.origin || target.pathname !== page.pathname) return none;
  } else if (!isNextResponseNext(result)) {
    const answered = proxyRedirect(result, page);
    const location = answered?.headers.get("location");
    if (answered && location) return { ...none, redirect: `${answered.status} ${location}` };
    // A rewrite, or an answer of the proxy's own (a 403, say), is a whole page: Next.js's router loads
    // the document when a navigation gets one, and so does this, where the pipeline serves it.
    if (routeId) return { ...none, redirect: `reload ${page.pathname}${page.search}` };
    throw new Error(`proxy.ts answered ${result.status} for this server function call`);
  }
  const passed = new Headers(nextRequestHeaders.get(result) ?? headers);
  passed.delete(PAGE_LOCATION_HEADER);
  const responseHeaders = new Headers();
  for (const [key, value] of result.headers) {
    if (key === "set-cookie") responseHeaders.append(key, value);
    else if (!key.startsWith("x-middleware-")) responseHeaders.set(key, value);
  }
  return { redirect: null, headers: passed, responseHeaders };
}

/** Runs `run` with `headers` as what headers() reports (src/start/next/headers.ts reads them). */
export function withPageHeaders<T>(headers: Headers, run: () => T): T {
  return pageHeaders.run(headers, run);
}

/**
 * Whether this runs inside a server function whose call was already checked (withPageHeaders): a server
 * function it calls is the app's own server code calling its own function, as under Next.js, not a
 * request from a browser.
 */
export function withinCheckedCall(): boolean {
  return pageHeaders.getStore() !== undefined;
}

declare global {
  // Next.js's fetch options; plain fetch ignores them.
  interface RequestInit {
    next?: { revalidate?: number | false; tags?: string[] };
  }
}
