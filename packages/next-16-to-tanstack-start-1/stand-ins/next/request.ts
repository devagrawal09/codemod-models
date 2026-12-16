// Next.js's request pipeline (next.config redirects, rewrites and headers, then proxy.ts) in front of
// TanStack Start's handler. Written by the Next.js to TanStack Start codemod; src/server.ts calls it.
import { AsyncLocalStorage } from "node:async_hooks";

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
  /** Not a Next.js option: hosts besides the app's own whose pages may call server functions, matched as Next.js matches next.config's experimental.serverActions.allowedOrigins (src/start/next-page-request.ts). */
  allowedOrigins?: string[];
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

/** A letter, digit or `-._~`: what a URL never needs to escape, so an escaped one is only another spelling. */
const UNRESERVED_ESCAPE = /%(?:[46][1-9A-F]|[57][0-9A]|3[0-9]|2[DE]|5F|7E)/gi;

/**
 * The one form of a request's path that everything here matches against: the path the router will match,
 * `{ path }`. A path with an escaped letter, digit or `-._~` (`/%61dmin`) is first sent to its plain spelling,
 * `{ redirect }`, so the router and the proxy both see `/admin`. A path the router would read more loosely than
 * the rules (whitespace at either end of a segment, which the server trims; a `.` or `..` segment; a
 * backslash; a broken escape) is refused, null. Routes match case-sensitively (src/router.tsx), as proxy.ts
 * matchers and next.config sources do, so `/ADMIN` is simply another path, which no route serves.
 */
export function requestPath(pathname: string): { path: string } | { redirect: string } | null {
  if (/[\\\x00-\x20\x7f-\uffff]/.test(pathname) || /%(?![0-9A-F]{2})/i.test(pathname)) return null;
  const plain = pathname.replace(UNRESERVED_ESCAPE, (escape) => String.fromCharCode(parseInt(escape.slice(1), 16)));
  if (plain !== pathname) return /^\/[/\\]/.test(plain) ? null : { redirect: plain };
  const path = decodeLikeRouter(pathname);
  const segments = path.split("/").slice(1);
  if (segments.some((segment) => /^\s|\s$/u.test(segment) || segment === "." || segment === "..")) return null;
  return { path };
}

function hasMatches(request: Request, url: URL, has: Has): boolean {
  let value: string | null | undefined;
  if (has.type === "header") value = request.headers.get(has.key ?? "");
  else if (has.type === "query") value = url.searchParams.get(has.key ?? "");
  else if (has.type === "host") value = url.hostname;
  else {
    const cookie = (request.headers.get("cookie") ?? "").split(";").map((c) => c.trim().split("="));
    value = cookie.find(([k]) => k === has.key)?.[1];
  }
  if (value === null || value === undefined) return false;
  return has.value === undefined || new RegExp(`^${has.value}$`).test(value);
}

function matchRule(rule: Matchable, request: Request, url: URL, pathname = url.pathname): Record<string, string> | null {
  const { regex } = compileSource(rule.source);
  const match = regex.exec(pathname);
  if (!match) return null;
  if (rule.has && !rule.has.every((h) => hasMatches(request, url, h))) return null;
  if (rule.missing && rule.missing.some((h) => hasMatches(request, url, h))) return null;
  return { ...match.groups };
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

function withHeaders(response: Response, headers: Headers): Response {
  if (![...headers.keys()].length) return response;
  const merged = new Headers(response.headers);
  for (const [key, value] of headers) {
    if (key === "set-cookie") merged.append(key, value);
    else merged.set(key, value);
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

// support/path-prefix.ts reads these; it runs in the browser too, so it can't import this module.
const PATH_PREFIX_HEADER = "x-next-path-prefix";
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

function matcherRegexes(matcher: string | string[] | undefined): RegExp[] | null {
  if (!matcher) return null;
  return (Array.isArray(matcher) ? matcher : [matcher]).map((m) => compileSource(m).regex);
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
  { config, proxy, matcher }: { config: NextConfig; proxy?: Proxy; matcher?: string | string[] },
  handle: (request: Request) => Promise<Response> | Response,
): Promise<Response> {
  const url = new URL(request.url);
  // Start's server function calls go to a fixed path; the page they load for is in a header.
  if (url.pathname.startsWith(process.env.TSS_SERVER_FN_BASE ?? "/_serverFn/"))
    return serverFunctionCall(request, { config, proxy, matcher }, handle);
  // The path the router will match, which every rule below matches too (requestPath).
  const form = requestPath(url.pathname);
  if (!form) return outsideMountResponse();
  if ("redirect" in form) {
    const location = `${form.redirect}${url.search}`;
    return new Response(new TextEncoder().encode(location), { status: 308, headers: { location, refresh: `0;url=${location}` } });
  }
  const { path } = form;
  const responseHeaders = new Headers();
  for (const rule of (await config.headers?.()) ?? []) {
    const params = matchRule(rule, request, url, path);
    if (params) for (const { key, value } of rule.headers) responseHeaders.set(key, fill(value, params));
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
  const proxyMatchers = matcherRegexes(matcher);
  if (proxy && (!proxyMatchers || proxyMatchers.some((r) => r.test(path)))) {
    const result = await proxy(toNextRequest(request), new NextFetchEvent(request));
    if (result) {
      const rewrite = rewriteOf(result);
      if (isNextResponseNext(result) || rewrite) {
        const passed = new Headers(nextRequestHeaders.get(result) ?? request.headers);
        // Cookies the proxy set are the route's to read in the same request, as under Next.js.
        const set = result.headers.getSetCookie().map((line) => line.split(";")[0] ?? "").filter((pair) => pair.includes("="));
        if (set.length) {
          // Pages API routes don't see the cookies proxy.ts set, only the request's (src/start/pages-api.ts restores them).
          passed.set("x-next-original-cookie", passed.get("cookie") ?? "");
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
      } else {
        return withHeaders(proxyRedirect(result, url), responseHeaders);
      }
    }
  }

  for (const phase of ["beforeFiles", "afterFiles"] as const) {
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


type Pipeline = { config: NextConfig; proxy?: Proxy; matcher?: string | string[] };

// Shared through globalThis: the function middleware that reads them (src/start/next-page-request.ts)
// may run in another bundle of the server than src/server.ts.
const shared = globalThis as typeof globalThis & {
  __nextToStartPipeline?: Pipeline;
  __nextToStartPageHeaders?: AsyncLocalStorage<Headers>;
};
const pageHeaders = (shared.__nextToStartPageHeaders ??= new AsyncLocalStorage<Headers>());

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
  return handle(request);
}

type Segment = { kind: "literal"; value: string } | { kind: "param"; name: string; optional: boolean } | { kind: "splat" };
type RoutePattern = { segments: Segment[]; prefix: boolean };

/**
 * The URL pattern of the route a file under src/routes defines, from TanStack's file names:
 * `route` is a layout (it covers the URLs below it), `index` the page itself, `_name` and `(group)`
 * add nothing to the URL, `$name` is a param, `{-$name}` an optional one, `$` the rest of the path,
 * and `[x]` escapes x. Null for a file that isn't a route.
 */
export function routeOfFile(filename: string | undefined): RoutePattern | null {
  const file = filename?.replace(/\\/g, "/").match(/(?:^|\/)routes\/(.+)\.[cm]?[jt]sx?$/)?.[1];
  if (!file) return null;
  const parts = file.split("/").flatMap((part) => part.split(/\.(?![^[]*\])/));
  const last = parts.pop();
  let prefix = true;
  if (last === "index") prefix = false;
  else if (last !== "route" && last !== "__root" && last !== undefined) parts.push(last);
  const segments: Segment[] = [];
  for (const part of parts) {
    if (part.startsWith("_") || /^\(.*\)$/.test(part)) continue;
    if (part === "$") segments.push({ kind: "splat" });
    else if (/^\$\w+$/.test(part)) segments.push({ kind: "param", name: part.slice(1), optional: false });
    else if (/^\{-\$\w+\}$/.test(part)) segments.push({ kind: "param", name: part.slice(3, -1), optional: true });
    else segments.push({ kind: "literal", value: part.replace(/\[(.)\]/g, "$1").replace(/_$/, "") });
  }
  return { segments, prefix };
}

/** The params `path` (decoded segments) gives the route, or null when the route doesn't serve it. */
function matchRoute(route: RoutePattern, path: string[], i = 0, j = 0, params: Record<string, string> = {}): Record<string, string> | null {
  const segment = route.segments[i];
  if (!segment) return route.prefix || j === path.length ? params : null;
  if (segment.kind === "splat") return { ...params, _splat: path.slice(j).join("/") };
  if (segment.kind === "literal") return path[j] === segment.value ? matchRoute(route, path, i + 1, j + 1, params) : null;
  const value = path[j];
  const taken = value ? matchRoute(route, path, i + 1, j + 1, { ...params, [segment.name]: value }) : null;
  return taken ?? (segment.optional ? matchRoute(route, path, i + 1, j, params) : null);
}

/** The route's URL for `params`, or null when they don't fill it. */
function routePath(route: RoutePattern, params: Record<string, string>): string | null {
  const out: string[] = [];
  for (const segment of route.segments) {
    if (segment.kind === "literal") out.push(encodeURIComponent(segment.value));
    else if (segment.kind === "splat") {
      const rest = params._splat ?? params["*"] ?? "";
      if (rest) out.push(...rest.split("/").map(encodeURIComponent));
    } else {
      const value = params[segment.name];
      if (value) out.push(encodeURIComponent(value));
      else if (!segment.optional) return null;
    }
  }
  return `/${out.join("/")}`;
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
export function localPage(hint: string | null | undefined, origin: string): URL | null {
  if (!hint || !hint.startsWith("/") || /^\/[/\\]/.test(hint) || /[\\\u0000-\u001f\u007f]/.test(hint)) return null;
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
  /** The request headers proxy.ts passed on, which headers() reports in the function. */
  headers: Headers | null;
  /** What proxy.ts set on its response (cookies), for the call's answer. */
  responseHeaders: Headers;
};

/**
 * Under Next.js a client navigation requests the page itself, so next.config's redirects and proxy.ts
 * run for the page's URL and headers() (with what proxy.ts adds, `x-pathname` say) describes it. For a
 * server function a route file defines (its loader or guard), this runs them for that route's URL:
 * the server knows the route from the function, and the call's params fill it. The browser's page
 * location is taken only when it is a URL of this origin that the same route serves with the same
 * params (then its search string comes along, for a `?redirect=` back to it); otherwise it is ignored,
 * so it can't pick which rules run. Any other server function runs proxy.ts for its own URL.
 */
export async function pageChecks(request: Request, fn: { filename?: string; params?: unknown }): Promise<PageChecks> {
  const none: PageChecks = { redirect: null, headers: null, responseHeaders: new Headers() };
  const pipeline = shared.__nextToStartPipeline;
  if (!pipeline) return none;
  const { config, proxy, matcher } = pipeline;
  const call = new URL(request.url);
  const route = routeOfFile(fn.filename);
  let page = call;
  if (route) {
    const params = stringParams(fn.params);
    const hinted = localPage(request.headers.get(PAGE_LOCATION_HEADER), call.origin);
    const path = hinted && pathSegments(hinted.pathname);
    const served = path && matchRoute(route, path);
    if (hinted && served && Object.entries(served).every(([name, value]) => (params[name] ?? (name === "_splat" ? params["*"] : undefined)) === value)) page = hinted;
    else {
      const own = routePath(route, params);
      if (own === null) throw new Error(`The call's params don't fill the URL of ${fn.filename}`);
      page = new URL(own, call.origin);
    }
  }
  const headers = new Headers(request.headers);
  headers.delete(PAGE_LOCATION_HEADER);
  const pageRequest = new Request(page, { method: "GET", headers });
  // What the router matches for the page, as the pipeline matches it (requestPath); a path it would send
  // elsewhere or refuse can't be served, so the call isn't either.
  const pageForm = requestPath(page.pathname);
  if (!pageForm || !("path" in pageForm)) throw new Error(`No page is served at ${page.pathname}`);
  const pagePath = pageForm.path;
  if (route) {
    for (const rule of (await config.redirects?.()) ?? []) {
      const redirect = redirectOf(rule, pageRequest, page, config.basePath, pagePath);
      const location = redirect && proxyRedirect(redirect, page).headers.get("location");
      if (redirect && location) return { ...none, redirect: `${redirect.status} ${location}` };
    }
  }
  const proxyMatchers = matcherRegexes(matcher);
  if (!proxy || (proxyMatchers && !proxyMatchers.some((r) => r.test(pagePath)))) return none;
  const result = await proxy(toNextRequest(pageRequest), new NextFetchEvent(pageRequest));
  if (!result) return none;
  if (!isNextResponseNext(result)) {
    const rewrite = rewriteOf(result);
    const location = rewrite ? null : proxyRedirect(result, page).headers.get("location");
    if (location) return { ...none, redirect: `${proxyRedirect(result, page).status} ${location}` };
    // A rewrite, or an answer of the proxy's own (a 403, say), is a whole page: Next.js's router loads
    // the document when a navigation gets one, and so does this, where the pipeline serves it.
    if (route) return { ...none, redirect: `reload ${page.pathname}${page.search}` };
    if (!rewrite) throw new Error(`proxy.ts answered ${result.status} for this server function call`);
    return none;
  }
  const passed = new Headers(headers);
  for (const [key, value] of nextRequestHeaders.get(result) ?? []) passed.set(key, value);
  const responseHeaders = new Headers();
  for (const [key, value] of result.headers) {
    if (key === "set-cookie") responseHeaders.append(key, value);
    else if (!key.startsWith("x-middleware-")) responseHeaders.set(key, value);
  }
  return { redirect: null, headers: passed, responseHeaders };
}

/** Runs `run` with `headers` as what headers() reports (src/start/next/headers.ts reads them). */
export function withPageHeaders<T>(headers: Headers | null, run: () => T): T {
  return headers ? pageHeaders.run(headers, run) : run();
}

declare global {
  // Next.js's fetch options; plain fetch ignores them.
  interface RequestInit {
    next?: { revalidate?: number | false; tags?: string[] };
  }
}
