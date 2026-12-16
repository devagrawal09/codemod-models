// Next.js's request pipeline (next.config redirects, rewrites and headers, then proxy.ts) in front of
// TanStack Start's handler. Written by the Next.js to TanStack Start codemod; src/server.ts calls it.
import { PAGE_LOCATION_HEADER, PAGE_REDIRECT_HEADER } from "./page-headers";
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
function redirectOf(rule: Redirect, request: Request, url: URL, basePath = ""): Response | null {
  const base = basePath && rule.basePath !== false ? stripTrailingSlashes(basePath) : "";
  if (base && url.pathname !== base && !url.pathname.startsWith(`${base}/`)) return null;
  const params = matchRule(rule, request, url, url.pathname.slice(base.length) || "/");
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
  const responseHeaders = new Headers();
  for (const rule of (await config.headers?.()) ?? []) {
    const params = matchRule(rule, request, url);
    if (params) for (const { key, value } of rule.headers) responseHeaders.set(key, fill(value, params));
  }

  const location = basePathSlashLocation(url, config, request.headers.has("x-nextjs-data"));
  if (location !== null) {
    return withHeaders(new Response(new TextEncoder().encode(location), { status: 308, headers: {
      location, refresh: `0;url=${location}`,
    } }), responseHeaders);
  }

  for (const rule of (await config.redirects?.()) ?? []) {
    const redirect = redirectOf(rule, request, url, config.basePath);
    if (redirect) return withHeaders(redirect, responseHeaders);
  }

  if (outsideBasePath(url.pathname, config.basePath)) return withHeaders(outsideMountResponse(), responseHeaders);

  const rewrites = await config.rewrites?.();
  let current = request;
  const proxyMatchers = matcherRegexes(matcher);
  if (proxy && (!proxyMatchers || proxyMatchers.some((r) => r.test(url.pathname)))) {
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
      const params = matchRule(rule, current, new URL(current.url));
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


/**
 * A server function call the router makes while it navigates (a route's loader or guard) is, under
 * Next.js, a request for the page itself: next.config's redirects and proxy.ts run for the page's URL,
 * and headers(), and what proxy.ts adds to them (`x-pathname`, say), describe the page. So for a call
 * that names its page, they run against a GET of that page with the call's headers: the request
 * headers the proxy passes on reach the server function, its response headers (cookies) come back with
 * the call's answer, and a redirect goes to the server function as a header, which it throws as the
 * router's redirect. A call without a page (made on the server, or by other clients) runs as it is.
 */
export async function serverFunctionCall(
  request: Request,
  { config, proxy, matcher }: { config: NextConfig; proxy?: Proxy; matcher?: string | string[] },
  handle: (request: Request) => Promise<Response> | Response,
): Promise<Response> {
  const headers = new Headers(request.headers);
  // Only this pipeline says where a page redirects.
  headers.delete(PAGE_REDIRECT_HEADER);
  const href = headers.get(PAGE_LOCATION_HEADER);
  const withRequestHeaders = (from: Headers) =>
    new Request(request.url, { method: request.method, headers: from, body: request.body, signal: request.signal, duplex: "half" } as RequestInit);
  if (!href || !href.startsWith("/") || href.startsWith("//")) return handle(withRequestHeaders(headers));
  const page = new URL(href, request.url);
  const pageRequest = new Request(page, { method: "GET", headers });
  const redirectTo = (response: Response) => {
    const answered = proxyRedirect(response, page);
    const location = answered.headers.get("location");
    if (!location) return null;
    headers.set(PAGE_REDIRECT_HEADER, `${answered.status} ${location}`);
    return handle(withRequestHeaders(headers));
  };
  for (const rule of (await config.redirects?.()) ?? []) {
    const redirect = redirectOf(rule, pageRequest, page, config.basePath);
    if (redirect) return (await redirectTo(redirect)) ?? handle(withRequestHeaders(headers));
  }
  const proxyMatchers = matcherRegexes(matcher);
  if (!proxy || (proxyMatchers && !proxyMatchers.some((r) => r.test(page.pathname)))) return handle(withRequestHeaders(headers));
  const result = await proxy(toNextRequest(pageRequest), new NextFetchEvent(pageRequest));
  if (!result) return handle(withRequestHeaders(headers));
  if (!isNextResponseNext(result)) {
    const redirected = rewriteOf(result) ? null : await redirectTo(result);
    if (redirected) return redirected;
    // A rewrite, or an answer of the proxy's own (a 403, say), is a whole page: Next.js's router loads
    // the document when a navigation gets one, and so does this, where the pipeline serves it.
    headers.set(PAGE_REDIRECT_HEADER, `reload ${page.pathname}${page.search}${page.hash}`);
    return handle(withRequestHeaders(headers));
  }
  // The request headers proxy.ts passed on, over the call's own (its body's content type stays the call's).
  const passed = new Headers(headers);
  for (const [key, value] of nextRequestHeaders.get(result) ?? []) passed.set(key, value);
  const answer = new Headers();
  for (const [key, value] of result.headers) {
    if (key === "set-cookie") answer.append(key, value);
    else if (!key.startsWith("x-middleware-")) answer.set(key, value);
  }
  return withHeaders(await handle(withRequestHeaders(passed)), answer);
}

declare global {
  // Next.js's fetch options; plain fetch ignores them.
  interface RequestInit {
    next?: { revalidate?: number | false; tags?: string[] };
  }
}
