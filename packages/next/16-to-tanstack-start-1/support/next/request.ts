// Next.js's request pipeline (next.config redirects, rewrites and headers, then proxy.ts) in front of
// TanStack Start's handler. Written by the Next.js to TanStack Start codemod; src/server.ts calls it.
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

function matchRule(rule: Matchable, request: Request, url: URL): Record<string, string> | null {
  const { regex } = compileSource(rule.source);
  const match = regex.exec(url.pathname);
  if (!match) return null;
  if (rule.has && !rule.has.every((h) => hasMatches(request, url, h))) return null;
  if (rule.missing && rule.missing.some((h) => hasMatches(request, url, h))) return null;
  return { ...match.groups };
}

function fill(destination: string, params: Record<string, string>): string {
  return destination.replace(/:([A-Za-z_]\w*)([*+?])?/g, (_all, name: string) => params[name] ?? "");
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

export async function runNextPipeline(
  request: Request,
  { config, proxy, matcher }: { config: NextConfig; proxy?: Proxy; matcher?: string | string[] },
  handle: (request: Request) => Promise<Response> | Response,
): Promise<Response> {
  const url = new URL(request.url);
  // Start's server function calls aren't Next.js requests: the browser makes them to this fixed path.
  if (url.pathname.startsWith(process.env.TSS_SERVER_FN_BASE ?? "/_serverFn/")) return handle(request);
  const responseHeaders = new Headers();
  for (const rule of (await config.headers?.()) ?? []) {
    const params = matchRule(rule, request, url);
    if (params) for (const { key, value } of rule.headers) responseHeaders.set(key, fill(value, params));
  }

  for (const rule of (await config.redirects?.()) ?? []) {
    const params = matchRule(rule, request, url);
    if (!params) continue;
    const location = new URL(fill(rule.destination, params), url);
    for (const [key, value] of url.searchParams) if (!location.searchParams.has(key)) location.searchParams.append(key, value);
    const status = rule.statusCode ?? (rule.permanent ? 308 : 307);
    return withHeaders(new Response(null, { status, headers: { location: location.toString() } }), responseHeaders);
  }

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
        return withHeaders(result, responseHeaders);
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
  return withHeaders(await handle(current), responseHeaders);
}

declare global {
  // Next.js's fetch options; plain fetch ignores them.
  interface RequestInit {
    next?: { revalidate?: number | false; tags?: string[] };
  }
}
