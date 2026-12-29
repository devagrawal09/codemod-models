// Next.js's request pipeline (next.config redirects, rewrites and headers, then proxy.ts) in front of
// TanStack Start's handler. Written by the Next.js to TanStack Start codemod; src/server.ts calls it.
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, statSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as internalHeaders from "./internal-headers.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import { PAGE_LOCATION_HEADER } from "./page-headers.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as nextServer from "./server-core.ts";

const { hasInternalHeader, ORIGINAL_COOKIE_HEADER, PATH_PREFIX_HEADER, withoutInternalHeaders } = internalHeaders;
const { isNextResponseNext, NextFetchEvent, nextRequestHeaders, rewriteOf, toNextRequest } = nextServer;
type NextFetchEvent = nextServer.NextFetchEvent;
type NextRequest = nextServer.NextRequest;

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

export type Proxy =
  | ((request: NextRequest, event: NextFetchEvent) => Response | undefined | Promise<Response | undefined>)
  | ((request: NextRequest, event: NextFetchEvent) => void | Promise<void>);

/** End of a custom path-to-regexp pattern, including its balanced outer parentheses. */
function sourceGroupEnd(source: string, start: number): number {
  let depth = 0;
  let inClass = false;
  for (let end = start; end < source.length; end++) {
    const char = source[end];
    if (char === "\\") { end++; continue; }
    if (char === "[") { inClass = true; continue; }
    if (char === "]") { inClass = false; continue; }
    if (inClass) continue;
    if (char === "(") depth++;
    else if (char === ")" && --depth === 0) return end + 1;
  }
  throw new SyntaxError(`Unbalanced Next.js source pattern at ${start}: ${source}`);
}

/** A Next.js `source` pattern (`/blog/:slug`, `/:path*`, `/(.*)`) as a RegExp with named groups. */
export function compileSource(source: string): { regex: RegExp; names: string[] } {
  const names: string[] = [];
  let pattern = "";
  let i = 0;
  while (i < source.length) {
    const char = source.charAt(i);
    const match = char === ":" ? /^:([A-Za-z_][\w]*)/.exec(source.slice(i)) : null;
    if (match) {
      const name = match[1] ?? "";
      i += match[0].length;
      const end = source[i] === "(" ? sourceGroupEnd(source, i) : i;
      const body = end > i ? source.slice(i + 1, end - 1) : "[^/]+?";
      i = end;
      const modifier = /[*+?]/.test(source.charAt(i)) ? source[i++] : "";
      names.push(name);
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
    } else if (char === "(") {
      const end = sourceGroupEnd(source, i);
      const group = source.slice(i, end);
      const modifier = /[*+?]/.test(source.charAt(end)) ? source.charAt(end) : "";
      pattern += group.startsWith("(?") ? `${group}${modifier}` : `(?:${group.slice(1, -1)})${modifier}`;
      i = end + modifier.length;
    } else {
      pattern += char.replace(/[.\\^$|{}[\]]/g, "\\$&");
      i++;
    }
  }
  return { regex: new RegExp(`^${pattern}/?$`), names };
}

// U+0000 to U+001F, as a character-class range. Spelled with code points: lint rejects a control character
// written in a regex (no-control-regex), and the patterns below are about exactly those characters.
const C0_CONTROLS = `${String.fromCharCode(0)}-${String.fromCharCode(0x1f)}`;
/** What the router escapes again after decoding a path: control characters and "<>`{}. */
const UNSAFE_IN_PATH = new RegExp(`[${C0_CONTROLS}\\x7f"<>\`{}]`, "g");
/** A path with none of these is already as the router reads it. */
const ESCAPED_OR_CONTROL = new RegExp(`[%\\\\${C0_CONTROLS}\\x7f]`);
/** A backslash, a space or control character, or anything past "~": no request path has one unescaped. */
const NOT_A_PATH_CHARACTER = new RegExp(`[\\\\${C0_CONTROLS} \\x7f-\\uffff]`);
/** Runs of control characters, which a header value can't carry. */
const CONTROL_RUNS = new RegExp(`[${C0_CONTROLS}\\x7f]+`, "g");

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
    return decoded.replace(UNSAFE_IN_PATH, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  };
  if (!ESCAPED_OR_CONTROL.test(path)) return path;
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
  if (NOT_A_PATH_CHARACTER.test(pathname) || /%(?![0-9A-F]{2})/i.test(pathname)) return null;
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
function matchRuleParts(rule: Matchable, request: Request, url: URL, pathname: string, raw = false): { path: Record<string, string>; has: Record<string, string> } | null {
  // `raw`: a path as sent (a spelling redirect or a non-route file), matched against the source as written.
  const { regex } = compileSource(raw ? rule.source : sourceAsRouterReads(rule.source));
  const match = regex.exec(pathname);
  if (!match) return null;
  const has = hasParams(request, url, rule.has, rule.missing);
  return has && { path: { ...match.groups }, has };
}

/** Next mounts both sides of a config rule, except external destinations and basePath: false.
 * Keep source matching local so metacharacters in a literal base path never become rule syntax. */
function matchDestination(rule: Rewrite, request: Request, url: URL, pathname: string, basePath?: string) {
  const base = basePath && rule.basePath !== false ? stripTrailingSlashes(basePath) : "";
  const source = insideBase(pathname, base);
  const parts = source === null ? null : matchRuleParts(rule, request, url, source);
  if (!parts) return null;
  const destination = base && rule.destination.startsWith("/") ? `${base}${rule.destination === "/" ? "" : rule.destination}` : rule.destination;
  return { params: { ...parts.path, ...parts.has }, destination };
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
  for (const [name, value] of Object.entries(has)) out[name] = typeof value === "string" ? value.replace(CONTROL_RUNS, (run) => encodeURIComponent(run)) : value;
  return out;
}

/** Whether a header rule's key has a param in it (`:name`), which Next.js fills from the request. */
/** A header key with a param in it (`x-:name`, or a numeric one, `x-:0`): a name a request would choose. */
function keyHasParam(key: string): boolean {
  return /:\w/.test(key);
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

/** Next merges query objects in request-first order. Overriding an existing key
 * replaces its values without moving it; repeated values stay together. Keep the
 * destination URL's escaped tokens rather than putting untrusted decoded text in
 * Location, while encoding forwarded request parameters like Next's querystring. */
function redirectSearch(incoming: URLSearchParams, destinationSearch: string): string {
  const fields: Record<string, string[]> = Object.create(null);
  for (const [key, value] of incoming) {
    (fields[key] ??= []).push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
  }
  const destination: Record<string, string[]> = Object.create(null);
  for (const segment of destinationSearch.slice(1).split("&")) {
    if (!segment) continue;
    // URLSearchParams strips a leading "?" when given a whole query. Add
    // the query separator ourselves because it is data in this one field.
    const keys = new URLSearchParams("?" + segment).keys();
    const key = keys.next().value;
    if (key !== undefined) (destination[key] ??= []).push(segment.includes("=") ? segment : segment + "=");
  }
  const query = Object.values({ ...fields, ...destination }).flat().join("&");
  return query ? "?" + query : "";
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
  const matched = matchDestination(rule, request, url, pathname, basePath);
  if (!matched) return null;
  const { params, destination } = matched;
  const internal = rule.destination.startsWith("/");
  // Next.js parses the destination as a URL first, so the "?" in `/post/:slug?tab=a` starts its query.
  const [, path = "", rest = ""] = /^([^?#]*)([\s\S]*)$/.exec(destination) ?? [];
  // Next's destination compiler treats the preceding slash as part of
  // an optional repeat parameter. Do not strip a literal trailing slash
  // or a separator in the destination's authority, query, or fragment.
  const authority = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(path)?.[0] ?? "";
  const pathnameTemplate = path.slice(authority.length).replace(/\/:([A-Za-z_]\w*)\*/g,
    (token, key: string) => params[key] === undefined ? "" : token);
  const filled = fill(authority + pathnameTemplate, params) + fill(rest, params);
  // An internal destination is resolved on a fixed origin: only its path, query and hash are used.
  const target = new URL(internal ? `/${filled.replace(/^[\\/]+/, "")}` : filled, internal ? "http://n" : url);
  const suffix = redirectSearch(url.searchParams, target.search) + target.hash;
  // URL serializes a bare HTTP origin with "/", even though Next's
  // destination compiler removed the whole path rather than leaving "/".
  const noAbsolutePath = Boolean(authority && path !== authority && !pathnameTemplate && target.pathname === "/");
  const absolutePath = target.href.split(/[?#]/, 1)[0] ?? target.href;
  const absolute = (noAbsolutePath ? absolutePath.slice(0, -1) : absolutePath) + suffix;
  // The fallback "/" used to parse an internal URL is not a literal slash
  // in the destination when an optional splat removed the entire path.
  const internalPath = pathnameTemplate ? target.pathname.replace(/[\\/]{2,}/g, "/") : "";
  const location = internal ? internalPath + suffix : absolute;
  const status = rule.statusCode ?? (rule.permanent ? 308 : 307);
  const headers = new Headers({ location });
  if (status === 308) headers.set("refresh", `0;url=${location}`);
  // Next ends the response with the destination without inferring Content-Type.
  return new Response(new TextEncoder().encode(location), { status, headers });
}

/** Only beforeFiles may override an existing static page. Dynamic routes run after afterFiles. */
function staticEndpoint(router: RouteMatcher | null, url: URL, basePath?: string): boolean {
  const path = insideBase(url.pathname, basePath);
  const match = router && path && exactMatch(router, path);
  const route = router && match && router.routesById[match.found];
  return Boolean(route && (route.options?.staticData?.nextToStartPage || route.options?.server?.handlers) && !route.fullPath.includes("$"));
}

function rewriteList(rewrites: Rewrites | undefined, phase: "beforeFiles" | "afterFiles"): Rewrite[] {
  if (!rewrites) return [];
  if (Array.isArray(rewrites)) return phase === "afterFiles" ? rewrites : [];
  return rewrites[phase] ?? [];
}

/**
 * The responses the public-file server (the bound assets.serve) gave: a file's answer, known by who made it, never by
 * its status (a proxy.ts can answer 200 itself). Server-side only; every re-wrap of one (withHeaders,
 * withStaticHeaders) carries the mark, so a rewrite's run can tell what its destination was.
 */
const servedFiles = new WeakSet<Response>();
const carryMark = (from: Response, to: Response): Response => {
  if (servedFiles.has(from)) servedFiles.add(to);
  return to;
};

// support/path-prefix.ts reads this; it runs in the browser too, so it can't import this module.
const PATH_PREFIX_COOKIE = "__next_path_prefix";

function withHeaders(response: Response, headers: Headers, order: "rules" | "rewrite" | "proxy" = "rules"): Response {
  if (![...headers.keys()].length || ruleErrors.has(response)) return response;
  const merged = new Headers(response.headers);
  if (order !== "rules") {
    // `headers` are an earlier step's (the source of a rewrite) and `response` a later step's (its target): the
    // target's ordinary headers win on a rewrite. On pass-through the proxy still wins for ordinary headers.
    // Always send the handler's cookies last: a proxy refresh must not undo a later deletion. Preserve each
    // line (even a repeated value after an intervening change), and keep the router's prefix marker first.
    const responseCookies = response.headers.getSetCookie();
    const marker = responseCookies.filter((cookie) => cookie.startsWith("__next_path_prefix="));
    const target = responseCookies.filter((cookie) => !cookie.startsWith("__next_path_prefix="));
    // A rewrite may have run the same proxy twice. Drop the earlier repeat, never the final write.
    const earlier = headers.getSetCookie();
    const repeated = order === "rewrite" ? new Set(target) : null;
    merged.delete("set-cookie");
    for (const cookie of marker) merged.append("set-cookie", cookie);
    for (const cookie of earlier) if (!repeated?.has(cookie)) merged.append("set-cookie", cookie);
    for (const cookie of target) merged.append("set-cookie", cookie);
  }
  for (const [key, value] of headers) {
    if (key === "set-cookie") {
      if (order === "rules") merged.append(key, value);
    } else if (order !== "rewrite" || !merged.has(key)) merged.set(key, value);
  }
  return carryMark(response, new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged }));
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

// A public mount removes leading segments, unlike a locale rewrite which
// adds them. Compare router paths, not query strings or trailing slashes:
// a rewrite can change both while still removing a mount. When either path
// cannot be classified, retain the destination check.
function needsMountGuard(source: URL, target: URL, basePath: string | undefined): boolean {
  const local = (url: URL) => {
    const form = requestPath(url.pathname);
    return form && "path" in form ? insideBase(form.path, basePath)?.replace(/\/$/, "") : undefined;
  };
  const from = local(source);
  const to = local(target);
  return from === undefined || to === undefined || (from.length > to.length && from.endsWith(to));
}

// A stripped mount's second check can deny the page, but cannot replace
// the source's cookies, forwarded headers or script policy on success.
async function proxyDecision(proxy: Proxy, request: Request, basePath: string | undefined, visitor?: URL) {
  const check = visitor ? request.clone() : request;
  const result = await proxy(requestForProxy(check, basePath), new NextFetchEvent(check));
  if (!visitor || !result) return result;
  if (isNextResponseNext(result)) return;
  const rewrite = rewriteOf(result);
  const location = rewrite ?? result.headers.get("location");
  if (location && (rewrite || [301, 302, 303, 307, 308].includes(result.status))) {
    // A language proxy may canonicalize the internal path to the very URL
    // being rendered. Compare the entire public path, including basePath.
    const path = (url: URL) => canonicalSpelling(url.pathname).replace(/\/$/, "");
    let target: URL;
    try { target = new URL(location, request.url); } catch { return result; }
    const same = (address: URL) => target.origin === address.origin && path(target) === path(address) && target.search === address.search;
    if (same(visitor) || (rewrite && same(new URL(request.url)))) return;
  }
  return result;
}

/** A direct beforeFiles rewrite that changes only the routing prefix, not the public URL's search or hash. */
function configPrefixOf(config: NextConfig, browser: URL, beforeFiles: string | undefined, result: URL): string | null {
  if (config.basePath || !beforeFiles || beforeFiles !== result.href || browser.hash !== result.hash) return null;
  return prefixOf(browser, result);
}

/** The prefix the browser's router adds (the cookie rememberPrefix sets), "" without one. */
function clientPrefix(cookie: string | null): string {
  const value = new RegExp(`(?:^|; )${PATH_PREFIX_COOKIE}=([^;]*)`).exec(cookie ?? "")?.[1] ?? "";
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

/** Hands a page request's prefix to the browser's router (support/path-prefix.ts), or clears an old one. */
function rememberPrefix(request: Request, prefix: string | null, headers: Headers): void {
  if (request.method !== "GET" || !request.headers.get("accept")?.includes("text/html")) return;
  const old = new RegExp(`(?:^|; )${PATH_PREFIX_COOKIE}=`).test(request.headers.get("cookie") ?? "");
  const marker = prefix
    ? `${PATH_PREFIX_COOKIE}=${encodeURIComponent(prefix)}; Path=/; SameSite=Lax`
    : old ? `${PATH_PREFIX_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax` : null;
  if (!marker) return;
  const cookies = headers.getSetCookie();
  headers.delete("set-cookie");
  headers.append("set-cookie", marker);
  for (const cookie of cookies) headers.append("set-cookie", cookie);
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

/** The slash policy for a canonical spelling in an app without a basePath. */
function unmountedSlashPath(path: string, config: NextConfig, isDataRequest: boolean): string | null {
  if (config.basePath || config.skipTrailingSlashRedirect) return null;
  if (path === "/" || path.includes("//")) return null;
  const hasSlash = path.endsWith("/");
  if (!hasSlash && !config.trailingSlash) return null;
  const bare = hasSlash ? path.slice(0, -1) : path;
  if (config.trailingSlash) {
    if (bare === "/.well-known" || bare.startsWith("/.well-known/")) return null;
    if (hasSlash ? isDataRequest || !/\.\w+$/.test(bare)
      : bare.slice(bare.lastIndexOf("/") + 1).includes(".")) return null;
  }
  return config.trailingSlash && !hasSlash ? `${path}/` : bare;
}

/** The built-in Next redirects for ordinary requests in an app without a basePath. */
function unmountedSlashLocation(request: Request, url: URL, config: NextConfig): string | null {
  const path = url.pathname;
  const target = unmountedSlashPath(path, config, request.headers.has("x-nextjs-data"));
  if (target === null) return null;
  // A Node request's URL may already have lost a spelling difference (e.g. a dot
  // segment) to the URL parser. The existing path and proxy policy owns those requests.
  // In Vite dev the pre middleware records this before handing the URL to the worker.
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV &&
    request.headers.has("x-middleware-next-to-start-normalized-path")) return null;
  const incoming = (request as Request & { runtime?: { node?: { req?: { url?: string; originalUrl?: string } } } }).runtime?.node?.req;
  const rawPath = (incoming?.originalUrl ?? incoming?.url)?.split("?", 1)[0];
  if (rawPath !== undefined && rawPath !== path) return null;
  return target + redirectSearch(url.searchParams, "");
}

/**
 * next.config's headers() rules for a request: the headers every matching rule sets, matched against `path`
 * (requestPath's form of the request's path) without the basePath (a rule with `basePath: false` aside). One
 * function for pages and static files, so the two can't drift.
 */
async function ruleHeaders(request: Request, url: URL, path: string, config: NextConfig): Promise<Headers> {
  return ruleHeadersFrom((await config.headers?.()) ?? [], request, url, path, config);
}

/** A rule's header that couldn't be set: logged by the rule's source and the key (a value may hold a secret). */
/** A header name a response can carry (RFC 9110's token). */
export function validHeaderName(name: string): boolean {
  return /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name);
}

/** A header value Node.js will send (its checkInvalidHeaderChar: tab, visible ASCII, Latin-1). */
export function validHeaderValue(value: string): boolean {
  return !/[^\t\x20-\x7e\x80-\xff]/.test(value);
}

/**
 * A matched rule's header that can't be sent (a value a param filled with bytes no response can carry): the
 * request fails, as on Next.js, rather than answer without a header the app configured. Names the rule and the key,
 * never the value.
 */
export class HeaderRuleError extends Error {
  readonly source: string;
  readonly key: string;
  constructor(source: string, key: string) {
    super(`next.config headers(): the rule for ${JSON.stringify(source)} matched, but its "${key}" header can't be sent with this request's values`);
    this.name = "HeaderRuleError";
    this.source = source;
    this.key = key;
  }
}

/**
 * The answer when a configured header can't be sent: a 500, as on Next.js, that no cache may keep (one request's bad
 * value must not leave a cached error at the URL for everyone). It never takes headers from a rule, a rewrite's
 * source or a merge (withHeaders and withStaticHeaders give it back as it is).
 */
const ruleErrors = new WeakSet<Response>();
export function ruleErrorResponse(): Response {
  const response = new Response(null, { status: 500, headers: { "cache-control": "no-store" } });
  ruleErrors.add(response);
  return response;
}

const reportedRules = new Set<string>();
/** Logs a HeaderRuleError once per rule and key, however many requests hit it. */
export function reportHeaderRule(error: HeaderRuleError): void {
  const id = `${error.source}\0${error.key}`;
  if (reportedRules.has(id) || reportedRules.size > 100) return;
  reportedRules.add(id);
  console.error(`[next-to-start] ${error.message} (answered 500; logged once)`);
}

/** The rules next.config's headers() gives (baked at build). */
export type HeaderRules = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>;

/** ruleHeaders on rules already in hand: synchronous, for a static server's head (static-headers*.ts). */
function ruleHeadersFrom(rules: HeaderRules, request: Request, url: URL, path: string, config: NextConfig, raw = false): Headers {
  // The rules read the request as a page's do: without the pipeline's internal headers or the page hint, which a
  // client can't send (internal-headers.ts). Done here, so no caller can match rules on a forged one.
  const seen = new Request(url, { method: request.method, headers: withoutHint(withoutInternalHeaders(request.headers), true) });
  const headers = new Headers();
  for (const rule of rules) {
    const source = rule.basePath === false ? path : insideBase(path, config.basePath);
    const parts = source === null ? null : matchRuleParts(rule, seen, url, source, raw);
    const params = parts && headerParams(parts);
    if (params)
      for (const { key, value } of rule.headers) {
        // A key with a param in it (`x-:name`) would let a request choose the header's name (Next.js fills it):
        // that header isn't sent, the rule's others are.
        if (keyHasParam(key)) warnParamKey(rule.source, key);
        else {
          // Every name and written value was checked when the app was built (next-config-at-build.ts); a value a param
          // filled with bytes no response can carry fails the request (HeaderRuleError), never drops the header.
          const filled = fill(value, params);
          if (!validHeaderName(key) || !validHeaderValue(filled)) throw new HeaderRuleError(rule.source, key);
          // Every Set-Cookie a rule gives is sent, as on Next.js; another header's last value wins.
          if (key.toLowerCase() === "set-cookie") headers.append(key, filled);
          else headers.set(key, filled);
        }
      }
  }
  return headers;
}

/**
 * next.config's headers() for a public file or build asset the static server answered, as Next.js applies them to
 * every response: the same rules, on the same request a page's are matched on (ruleHeadersFrom strips it) and the
 * page's path (requestPath). A spelling the static server reads as the file but a page would be redirected from
 * (`/%6Cogo.svg`) is matched on the spelling it would be redirected to. A real file's name the router has no path
 * for (an escaped space leading or ending a segment, `/%20a.txt`) is matched on the path as it was sent, as Next.js
 * matches its rules there (on the raw `%20`): the file was served, so its rules apply.
 */
export function staticFileHeadersFrom(rules: HeaderRules, request: Request, config: NextConfig): Headers {
  if (rules.length === 0) return new Headers();
  const url = new URL(request.url);
  let form = requestPath(url.pathname);
  if (form && "redirect" in form) form = requestPath(form.redirect);
  return form && "path" in form ? ruleHeadersFrom(rules, request, url, form.path, config) : ruleHeadersFrom(rules, request, url, url.pathname, config, true);
}

/** staticFileHeadersFrom with the config's own rules. */
export async function staticFileHeaders(request: Request, config: NextConfig): Promise<Headers> {
  return staticFileHeadersFrom((await config.headers?.()) ?? [], request, config);
}

/**
 * What describes the bytes the static server sent (its validator, the range, the length, the encoding): never a
 * rule's, whether or not the static server set one, since a rule can't know which representation went out.
 */
export const STATIC_FILE_ONLY_HEADERS = ["etag", "content-range", "content-length", "content-encoding"];
/** What the static server decided when it set one (its date, range support). */
export const STATIC_FILE_HEADERS = ["last-modified", "accept-ranges"];

/**
 * Vary for a static response: every dimension the static server's answer varies on and every one a rule names, once
 * each (case-insensitively, in that order); `*` from either is `*`. The same on a 200, a 304 and an encoded variant,
 * since both inputs are.
 */
export function mergeVary(server: string | null, rule: string | null): string | null {
  const tokens = [server, rule].flatMap((value) => (value ?? "").split(",").map((token) => token.trim()).filter(Boolean));
  if (tokens.length === 0) return null;
  if (tokens.includes("*")) return "*";
  const seen = new Map<string, string>();
  for (const token of tokens) if (!seen.has(token.toLowerCase())) seen.set(token.toLowerCase(), token);
  return [...seen.values()].join(", ");
}

/**
 * next.config's headers onto a static server's headers for a file, the one policy on every static path (Nitro's
 * handler, static-headers.ts; serve(); vite dev's, static-headers-dev.ts): a rule's value wins (Cache-Control
 * included), as on Next.js, except for the file's own metadata (STATIC_FILE_ONLY_HEADERS; STATIC_FILE_HEADERS when the
 * server set one); Vary is merged (mergeVary); every Set-Cookie is kept. With a rule, a file with no Cache-Control from
 * either gets Next.js's `public, max-age=0`; with none, nothing changes. `preferTarget`: what `target` already has
 * wins (a rewrite's destination over its source's rules), the same protections either way.
 */
export function applyStaticHeaders(target: Headers, headers: Headers, preferTarget = false): boolean {
  const add = new Headers(headers);
  for (const key of STATIC_FILE_ONLY_HEADERS) add.delete(key);
  for (const key of STATIC_FILE_HEADERS) if (target.has(key)) add.delete(key);
  if (![...add.keys()].length) return false;
  const vary = mergeVary(target.get("vary"), add.get("vary"));
  add.delete("vary");
  if (!add.has("cache-control") && !target.has("cache-control")) add.set("cache-control", "public, max-age=0");
  const cookies = target.getSetCookie();
  for (const [key, value] of add) {
    // A rewrite's destination already sending the same cookie, the same in full (its own run of the same rule), isn't
    // sent it twice; one of the same name with other attributes is (Next.js measured: README).
    if (key === "set-cookie") {
      if (!preferTarget || !cookies.includes(value)) target.append(key, value);
    } else if (!preferTarget || !target.has(key)) target.set(key, value);
  }
  if (vary !== null) target.set("vary", vary);
  return true;
}

/** A static server's Response for a file with next.config's headers on it (applyStaticHeaders). */
export function withStaticHeaders(response: Response, headers: Headers, preferResponse = false): Response {
  if (ruleErrors.has(response)) return response;
  const merged = new Headers(response.headers);
  if (!applyStaticHeaders(merged, headers, preferResponse)) return response;
  return carryMark(response, new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged }));
}

// Like Next's App Router, prefer script-src over default-src. Only support one
// policy with a base64 nonce. Don't turn an arbitrary request header into script
// authorization: require the proxy to forward AND return the same nonce.
function scriptNonce(headers: Headers | undefined): string | undefined {
  const policy = headers?.get("content-security-policy");
  if (!policy || policy.includes(",")) return;
  const directives = policy.split(";").map(part => part.trim().split(/\s+/));
  const sources = directives.find(parts => parts[0] === "script-src") ?? directives.find(parts => parts[0] === "default-src");
  const token = sources?.slice(1).find(source => source.startsWith("'nonce-"));
  return token?.match(/^'nonce-([a-zA-Z0-9+/_-]+={0,2})'$/)?.[1];
}

export async function runNextPipeline(
  request: Request,
  pipeline: Pipeline,
  handle: (request: Request, publicMount: string | undefined, page: { nonce: string | undefined; rewrittenPage: string | undefined; verifiedSearch: string | undefined }) => Promise<Response> | Response,
  staticRewrite?: { ancestors: readonly string[]; proxySetCookies: boolean; nonce?: string | undefined; guardRefusal?: boolean },
  entry?: Request,
): Promise<Response> {
  const { config, proxy } = pipeline;
  // This run decides next.config's headers() for the answer (otherAnswersWithRuleHeaders adds them to no answer of its).
  claimRuleHeaders();
  const url = new URL(request.url);
  const slash = entry ? null : unmountedSlashLocation(request, url, config);
  // Every request enters here (the server entry, the static proxy, the basePath guard; vite dev through the
  // same server entry), and nothing before this uses the pipeline's internal headers. Next.js strips its internal headers
  // (x-middleware-*) from every incoming request; the pipeline's own (internal-headers.ts: the prefix the router
  // matches under, the pages API's original cookies) go the same way, so a client can't set what proxy.ts or the
  // pipeline would. What the app's own proxy.ts sets later still reaches the page. Only where the request enters:
  // a run for a rewrite's target (staticRewrite) carries the headers this pipeline set, which are its own.
  const functionBase = process.env.TSS_SERVER_FN_BASE ?? "/_serverFn/";
  const functionCall = url.pathname.startsWith(functionBase);
  // The page hint (PAGE_LOCATION_HEADER) belongs to server function calls, where pageChecks reads it as a claim
  // to check; no other request has one.
  if (!staticRewrite && (hasInternalHeader(request.headers) || (!functionCall && request.headers.has(PAGE_LOCATION_HEADER))))
    request = new Request(request.url, {
      method: request.method,
      headers: withoutHint(withoutInternalHeaders(request.headers), !functionCall),
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      signal: request.signal,
      duplex: "half",
    } as RequestInit);
  // Start's server function calls go to a fixed path; the page they load for is in a header.
  if (functionCall) return serverFunctionCall(request, pipeline, next =>
    handle(next, undefined, { nonce: undefined, rewrittenPage: undefined, verifiedSearch: undefined }));
  // The path the router will match, which every rule below matches too (requestPath). A path not in its one
  // spelling gets ONE 308, here, before anything else runs: to its one spelling, to a public file's own path when
  // it names one (the asset index's canonicalPathOf), and with the basePath and trailingSlash policy applied, so a
  // request never takes two redirects to get where it's going.
  const form = requestPath(url.pathname);
  if (!form) return outsideMountResponse();
  const spelled = "redirect" in form ? form.redirect : url.pathname;
  const publicIndex = request.method === "GET" || request.method === "HEAD" ? shared.__nextToStartPublicAssets : undefined;
  const assetPath = publicIndex?.canonicalPathOf?.(spelled);
  // A rewrite's target is routed as written: the spelling redirects are for the browser's URL, which a rewrite keeps.
  if (!entry && ("redirect" in form || (assetPath !== undefined && assetPath !== url.pathname))) {
    const target = new URL(`${assetPath ?? spelled}${url.search}`, url);
    const isDataRequest = request.headers.has("x-nextjs-data");
    const unmountedPath = assetPath !== undefined || target.pathname.startsWith(functionBase) || publicIndex?.has(target.pathname)
      ? null : unmountedSlashPath(target.pathname, config, isDataRequest);
    const location = basePathSlashLocation(target, config, isDataRequest) ?? `${unmountedPath ?? target.pathname}${target.search}`;
    // One hop, never a loop: where it points must itself be final (its one spelling, the file's own path).
    const finalPath = new URL(location, url).pathname;
    const final = requestPath(finalPath);
    const again = shared.__nextToStartPublicAssets?.canonicalPathOf?.(finalPath);
    if (!final || "redirect" in final || (again !== undefined && again !== finalPath)) return outsideMountResponse();
    // Match the incoming spelling, as Next does, not a second path the browser
    // hasn't requested yet. In particular, never set a destination-only cookie.
    let headers: Headers;
    try {
      headers = ruleHeadersFrom((await config.headers?.()) ?? [], request, url, url.pathname, config, true);
    } catch (error) {
      if (!(error instanceof HeaderRuleError)) throw error;
      reportHeaderRule(error);
      return ruleErrorResponse();
    }
    // A user-supplied rule can't change this redirect's destination or describe
    // bytes we generated. Keep the already validated one-hop local target.
    for (const key of STATIC_FILE_ONLY_HEADERS) headers.delete(key);
    headers.set("location", location);
    headers.set("refresh", `0;url=${location}`);
    return new Response(new TextEncoder().encode(location), { status: 308, headers });
  }
  const path = "path" in form ? form.path : url.pathname;
  // Only our recursive call has an entry Request. A header, cookie or query
  // parameter cannot skip the proxy on a fresh request. Mounts and public
  // files keep their destination checks, even behind a page rewrite.
  const internalPage = entry !== undefined && (staticRewrite?.ancestors.length === 1 || staticRewrite?.guardRefusal) &&
    assetPath === undefined &&
    !publicIndex?.has(url.pathname) && !publicIndex?.needsProxy(url.pathname);
  let responseHeaders: Headers;
  try {
    responseHeaders = internalPage ? new Headers() : await ruleHeaders(request, url, path, config);
  } catch (error) {
    if (!(error instanceof HeaderRuleError)) throw error;
    // A configured header this request can't carry: fail it, as Next.js does (its status, measured: README).
    reportHeaderRule(error);
    return ruleErrorResponse();
  }
  // The spelling and asset checks above still own noncanonical paths. Next's
  // built-in slash redirect runs before the app's redirects and proxy, and
  // does not send headers() rules on that response.
  // An extensionless public file must not acquire a slash. Conversely, dev
  // indexes directory aliases too; remove a trailing slash before proxy.
  if (slash !== null && "path" in form && (!config.trailingSlash || !publicIndex?.has(url.pathname))) {
    return new Response(new TextEncoder().encode(slash), { status: 308, headers: {
      location: slash, refresh: `0;url=${slash}`,
    } });
  }
  let ruleCookies = responseHeaders.getSetCookie().length;
  const preferProxyCookies = () => {
    if (staticRewrite) staticRewrite.proxySetCookies = true;
    if (ruleCookies === 0) return;
    // Only replace the rule cookies; the router's prefix marker and any proxy cookies already added stay.
    const retained = responseHeaders.getSetCookie().slice(ruleCookies);
    responseHeaders.delete("set-cookie");
    for (const cookie of retained) responseHeaders.append("set-cookie", cookie);
    ruleCookies = 0;
  };

  const location = entry ? null : basePathSlashLocation(url, config, request.headers.has("x-nextjs-data"));
  if (location !== null) {
    return withHeaders(new Response(new TextEncoder().encode(location), { status: 308, headers: {
      location, refresh: `0;url=${location}`,
    } }), responseHeaders);
  }

  for (const rule of internalPage ? [] : (await config.redirects?.()) ?? []) {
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
      const ancestors = staticRewrite?.ancestors ?? [];
      if (ancestors.length >= 5 || ancestors.includes(target.href))
        return withHeaders(new Response(null, { status: 508 }), responseHeaders);
      // Next resolves a matched public rewrite destination under its own policy.
      // Preserve the source's headers, but let the destination's headers win.
      const destination = { ancestors: [...ancestors, url.href], proxySetCookies: false, nonce };
      const resolved = await runNextPipeline(candidate, pipeline, handle, destination);
      if (destination.proxySetCookies) preferProxyCookies();
      // Where the rewrite landed: a file the public-file server answered (servedFiles) gets the source's rules under the
      // static policy, the destination's own winning; anything else (proxy.ts's own answer) the generic merge.
      return servedFiles.has(resolved) ? withStaticHeaders(resolved, responseHeaders, true) : withHeaders(resolved, responseHeaders, "rewrite");
    }
    // serve() answers only with the file (static-proxy.ts): the file's metadata stays its own, as on every static path.
    const response = await assets.serve(candidate);
    if (!response) return undefined;
    servedFiles.add(response);
    return withStaticHeaders(response, responseHeaders);
  };
  // request's path is in its one spelling here (requestPath sent any other there first), so proxy.ts reads the
  // string the router matches; its matcher tests the decoded path without the basePath, and nextUrl.pathname leaves
  // the basePath out, as in Next.js.
  // Carry only the prior hop's verified nonce, never one read from an
  // incoming request. A policy at the destination supersedes that grant.
  let nonce = responseHeaders.has("content-security-policy") ? undefined : staticRewrite?.nonce;
  let proxied = false;
  let proxySetCookies = false;
  const visitor = internalPage ? new URL(entry.url) : undefined;
  // A guard may rewrite to a refusal page. Render that page without
  // asking a third time; protected files still have their own checks.
  const mounted = visitor && !staticRewrite?.guardRefusal && needsMountGuard(visitor, url, config.basePath);
  if ((!internalPage || mounted) && proxy && proxyCoversPath(pipeline, path, request)) {
    const result = await proxyDecision(proxy, request, config.basePath, visitor);
    if (result) {
      // Proxy cookies replace rule cookies even on a terminal response or a recursive rewrite to a public file.
      const proxyCookies = result.headers.getSetCookie();
      if (proxyCookies.length) {
        proxySetCookies = true;
        preferProxyCookies();
      }
      const rewrite = rewriteOf(result);
      if (isNextResponseNext(result) || rewrite) {
        proxied = true;
        const forwardedNonce = scriptNonce(nextRequestHeaders.get(result));
        if (result.headers.has("content-security-policy"))
          nonce = forwardedNonce && forwardedNonce === scriptNonce(result.headers) ? forwardedNonce : undefined;
        const passed = new Headers(nextRequestHeaders.get(result) ?? request.headers);
        // Cookies the proxy set are the route's to read in the same request, as under Next.js.
        const set = proxyCookies.map((line) => line.split(";")[0] ?? "").filter((pair) => pair.includes("="));
        if (set.length) {
          // Pages API routes don't see the cookies proxy.ts set, only the request's (src/start/pages-api.ts restores them).
          passed.set(ORIGINAL_COOKIE_HEADER, passed.get("cookie") ?? "");
          const cookies = new Map((passed.get("cookie") ?? "").split(";").map((p) => p.trim()).filter(Boolean).map((p) => [p.slice(0, p.indexOf("=")), p] as const));
          for (const pair of set) cookies.set(pair.slice(0, pair.indexOf("=")), pair);
          passed.set("cookie", [...cookies.values()].join("; "));
        }
        for (const [key, value] of result.headers) {
          if (key === "set-cookie") responseHeaders.append(key, value);
          else if (!key.startsWith("x-middleware-")) responseHeaders.set(key, value);
        }
        const target = rewrite ? new URL(rewrite, url) : url;
        const nextRequest = new Request(target, { method: request.method, headers: passed, body: request.body, duplex: "half" } as RequestInit);
        if (target.origin === url.origin && target.href !== url.href) {
          // Continue with the rewritten URL, not a new browser request. A
          // protected file still gets its own policy; bound those recursive
          // checks even when a proxy keeps rewriting to another file.
          const ancestors = staticRewrite?.ancestors ?? [];
          if (ancestors.length >= 5 || ancestors.includes(target.href))
            return withHeaders(new Response(null, { status: 508 }), responseHeaders);
          // This permission applies only to the immediate refusal page, not
          // to any later rewrite by a file guard or a config continuation.
          const destination = { ancestors: [...ancestors, url.href], proxySetCookies: false, nonce, guardRefusal: Boolean(mounted) };
          const resolved = await runNextPipeline(nextRequest, pipeline, handle, destination, entry ?? request);
          if (destination.proxySetCookies) preferProxyCookies();
          return withHeaders(resolved, responseHeaders, "rewrite");
        }
        current = nextRequest;
      } else {
        return withHeaders(proxyRedirect(result, url), responseHeaders);
      }
    }
  }

  let configBeforeFiles: string | undefined;
  for (const phase of ["beforeFiles", "afterFiles"] as const) {
    if (phase === "afterFiles" && shared.__nextToStartPublicAssets) {
      const asset = await serveAsset(current);
      if (asset) return asset;
    }
    const rules = rewriteList(rewrites, phase);
    if (phase === "afterFiles" && rules.length && staticEndpoint(await pipeline.configPageRouter?.() ?? null, new URL(current.url), config.basePath)) break;
    for (const rule of rules) {
      const currentUrl = new URL(current.url);
      const currentPath = requestPath(currentUrl.pathname);
      if (!currentPath || !("path" in currentPath)) return withHeaders(outsideMountResponse(), responseHeaders);
      const matched = matchDestination(rule, current, currentUrl, currentPath.path, config.basePath);
      if (!matched) continue;
      const target = new URL(fill(matched.destination, matched.params), url);
      if (target.origin !== url.origin) return withHeaders(await fetch(new Request(target, current)), responseHeaders, proxySetCookies ? "proxy" : "rules");
      if (target.pathname === currentUrl.pathname) {
        target.search = redirectSearch(currentUrl.searchParams, target.search);
      }
      if (phase === "beforeFiles" && current.url === request.url) configBeforeFiles = target.href;
      else configBeforeFiles = undefined;
      current = new Request(target, current);
      break;
    }
  }
  let publicMount: string | undefined;
  if (entry) {
    // Routed here by a proxy rewrite. A target that only puts a prefix in front of the browser's path (`/polls` ->
    // `/en/polls`) keeps the browser's URL: the router adds the prefix itself (support/path-prefix.ts), so the page
    // it renders and the browser agree on the URL. Not when next.config rewrote it further.
    const browser = new URL(entry.url);
    const prefix = current.url === url.href ? prefixOf(browser, url) : null;
    rememberPrefix(entry, prefix, responseHeaders);
    if (prefix) {
      const headers = new Headers(current.headers);
      headers.set(PATH_PREFIX_HEADER, prefix);
      current = new Request(browser, { method: current.method, headers, body: current.body, duplex: "half" } as RequestInit);
    } else if (!config.basePath && current.url === url.href && staticRewrite?.ancestors.length === 1 &&
        entry.method === "GET" && entry.headers.get("accept")?.includes("text/html") && pipeline.configPageRouter) {
      // Inverse of a locale rewrite: the browser has an extra mount segment.
      // Keep routing the actual destination. Only hand a confirmed page mount
      // to this document's hydrator, never an endpoint, file or later rewrite.
      const mount = prefixOf(url, browser);
      const router = mount ? await pipeline.configPageRouter() : null;
      const match = router ? exactMatch(router, url.pathname) : null;
      if (mount && match && router?.routesById[match.found]?.options?.staticData?.nextToStartPage &&
          canonicalPath(router, match, url.origin)?.replace(/\/$/, "") === url.pathname.replace(/\/$/, ""))
        publicMount = mount;
    }
  } else if (!staticRewrite && pipeline.configPageRouter && request.method === "GET" && request.headers.get("accept")?.includes("text/html")) {
    // Render using the browser's original URL only when the *real* destination is a generated page.
    // Never route an endpoint or an unknown destination through the client's prefix projection.
    const target = new URL(current.url);
    const candidate = configPrefixOf(config, url, configBeforeFiles, target);
    const router = candidate ? await pipeline.configPageRouter() : null;
    const match = router ? exactMatch(router, target.pathname) : null;
    const canonical = match && router ? canonicalPath(router, match, target.origin) : null;
    const prefix = match && router?.routesById[match.found]?.options?.staticData?.nextToStartPage &&
      canonical !== null && canonical.replace(/\/$/, "") === target.pathname.replace(/\/$/, "") ? candidate : null;
    if (proxied || rewriteList(rewrites, "beforeFiles").length) rememberPrefix(request, prefix, responseHeaders);
    if (prefix) {
      const headers = new Headers(current.headers);
      headers.set(PATH_PREFIX_HEADER, prefix);
      current = new Request(url, { method: current.method, headers, signal: current.signal });
    }
  } else if (proxied) rememberPrefix(request, null, responseHeaders);
  // The Router represents its internal "/" as "<base>/". Adapt only the
  // request handed to Start, after Next-style headers, redirects and proxy.
  const startUrl = new URL(current.url);
  const routedPath = startUrl.pathname;
  if (config.basePath && startUrl.pathname === config.basePath) {
    startUrl.pathname += "/";
    current = new Request(startUrl, current);
  }
  // A rewrite to a different page can leave the browser at an address with no client route.
  // Give this one HTML document its verified route, never a query, a header or a rule to reuse.
  const original = entry ?? request;
  const visible = new URL(original.url);
  let rewrittenPage: string | undefined;
  let pageSearch: string | undefined;
  const pagePath = insideBase(startUrl.pathname, config.basePath);
  if (!publicMount && pagePath && pipeline.configPageRouter && original.method === "GET" &&
      original.headers.get("accept")?.includes("text/html") && startUrl.origin === visible.origin &&
      (routedPath !== visible.pathname || startUrl.search !== visible.search) && !startUrl.pathname.startsWith("//")) {
    const router = await pipeline.configPageRouter();
    const match = router && exactMatch(router, pagePath);
    if (router && match && router.routesById[match.found]?.options?.staticData?.nextToStartPage &&
        canonicalPath(router, match, startUrl.origin)?.replace(/\/$/, "") === pagePath.replace(/\/$/, "")) {
      if (routedPath !== visible.pathname) rewrittenPage = startUrl.pathname;
      if (startUrl.search !== visible.search) pageSearch = startUrl.search;
    }
  }
  return withHeaders(await handle(current, publicMount, { nonce, rewrittenPage, verifiedSearch: pageSearch }), responseHeaders, proxySetCookies ? "proxy" : "rules");
}


export type Pipeline = {
  config: NextConfig;
  proxy?: Proxy | undefined;
  matcher?: ProxyMatcher | ProxyMatcher[] | undefined;
  /** Deliberately available only to the renderer, never required by the static or RPC boundary. */
  configPageRouter?: () => Promise<RouteMatcher | null>;
};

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
  __nextToStartRuleHeaderClaims?: AsyncLocalStorage<{ claimed: boolean }>;
};
const pageHeaders = (shared.__nextToStartPageHeaders ??= new AsyncLocalStorage<Headers>());
const ruleHeaderClaims = (shared.__nextToStartRuleHeaderClaims ??= new AsyncLocalStorage<{ claimed: boolean }>());

/**
 * Says that whoever is answering the request being served decides next.config's headers() for it: the request pipeline
 * (runNextPipeline, for everything the server entry answers) and the static handler's wrapper (static-handler.ts, for
 * a file). otherAnswersWithRuleHeaders then leaves that answer as it is.
 */
export function claimRuleHeaders(): void {
  const claim = ruleHeaderClaims.getStore();
  if (claim) claim.claimed = true;
}

/**
 * next.config's headers() on the answers nobody else put them on. Nitro routes a request to a route another plugin
 * registered (a library's Vite plugin serving its own endpoints) before the server entry's catch-all, and answers some
 * itself (a route rule, its error handler): the request pipeline never runs for those, so they would go out without
 * the app's headers, where Next.js sends its rules with every response. Wraps the server's fetch: an answer the
 * pipeline or the static handler's wrapper claimed (claimRuleHeaders) is returned as it is, so nothing is applied
 * twice; any other gets every matching rule, matched as a page's are (staticFileHeadersFrom: the same request, the
 * same path) and merged as a page's are (withHeaders: a rule's value over the answer's own, every Set-Cookie kept).
 * Headers only: the status and the body (never read, a stream stays a stream) are the answer's. A matched rule's value
 * that can't be sent fails the request, as for a page. With no rules, `fetch` itself is returned.
 */
export function otherAnswersWithRuleHeaders(
  rules: HeaderRules,
  config: NextConfig,
  fetch: (request: Request) => Response | Promise<Response>,
): (request: Request) => Response | Promise<Response> {
  if (rules.length === 0) return fetch;
  return async (request) => {
    // A public file's request the pipeline already ran for (continuePublicRequest): that run's headers go on its answer.
    if (shared.__nextToStartPublicContinuations?.has(request)) return fetch(request);
    const claim = { claimed: false };
    const response = await ruleHeaderClaims.run(claim, () => fetch(request));
    if (claim.claimed) return response;
    try {
      return withHeaders(response, staticFileHeadersFrom(rules, request, config));
    } catch (error) {
      if (!(error instanceof HeaderRuleError)) throw error;
      reportHeaderRule(error);
      void response.body?.cancel().catch(() => {});
      return ruleErrorResponse();
    }
  };
}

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
  /** A verified page loader receives the rewritten query, not the router or an action. */
  pageSearch?: string;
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
  routesById: Record<string, { fullPath: string; children?: unknown; options?: { server?: { handlers?: unknown }; staticData?: { nextToStartPage?: unknown; nextToStartNoPage?: boolean } } }>;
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

/** The page a server function call names, routed for that call (routeHint). */
type RoutedHint =
  /** A route: the path the router matches (with the prefix proxy.ts rewrote under), what proxy.ts passed on. */
  | { kind: "route"; configRewrite?: boolean; pageSearch?: string; routerPath: string; prefix: string | null; configPrefix?: string | null; headers: Headers; responseHeaders: Headers }
  | { kind: "redirect"; redirect: string; responseHeaders: Headers; destination?: string }
  | { kind: "answered"; status: number; responseHeaders: Headers; destination?: string }
  | { kind: "refused"; why: string; responseHeaders: Headers; mounted?: boolean };

/**
 * Routes the page a call names as Next.js routes an action posted to it: next.config's redirects, proxy.ts
 * (including the destination of a stripped mount), next.config's rewrites, public files. Nothing is served or
 * fetched, and the prefix proxy.ts rewrote under goes in front of the path, straight from this routing.
 */
async function routeHint(hinted: URL, method: string, headers: Headers, pipeline: Pipeline | undefined, basePath: string, router: RouteMatcher, mounted?: URL): Promise<RoutedHint> {
  const responseHeaders = new Headers();
  const refused = (why: string): RoutedHint => ({ kind: "refused", why, responseHeaders });
  const form = requestPath(hinted.pathname);
  if (!form || !("path" in form)) return refused("not a path the router serves in that spelling");
  if (!pipeline) {
    const bare = withoutBase(hinted.pathname, basePath);
    return bare === null ? refused("outside the basePath") : { kind: "route", routerPath: bare, prefix: null, headers, responseHeaders };
  }
  const { config, proxy } = pipeline;
  const path = form.path;
  const request = new Request(hinted, { method, headers });
  for (const rule of mounted ? [] : (await config.redirects?.()) ?? []) {
    const redirect = redirectOf(rule, request, hinted, config.basePath, path);
    if (!redirect) continue;
    const location = proxyRedirect(redirect, hinted).headers.get("location");
    return location ? { kind: "redirect", redirect: `${redirect.status} ${location}`, responseHeaders } : refused("next.config redirects it nowhere");
  }
  if (outsideBasePath(path, config.basePath)) return refused("outside the basePath");
  const rewrites = await config.rewrites?.();
  let current = request;
  let routedPrefix: string | null = null;
  const publicFile = (candidate: Request) => {
    const assets = shared.__nextToStartPublicAssets;
    const target = new URL(candidate.url);
    return Boolean(assets && target.origin === hinted.origin && assets.has(target.pathname));
  };
  if (proxy && proxyCoversPath(pipeline, path, request)) {
    const result = await proxyDecision(proxy, request, config.basePath, mounted);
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
        let target = rewrite ? new URL(rewrite, hinted) : hinted;
        if (mounted && target.href !== hinted.href) {
          // Deliver the guard's cookies before the client reloads the public
          // document. Never run a loader or action on the refusal page's behalf.
          for (const value of result.headers.getSetCookie()) responseHeaders.append("set-cookie", value);
          return refused("another proxy rewrite after a public mount");
        }
        const prefix = rewrite ? prefixOf(hinted, target) : null;
        // A rewrite under a prefix keeps the request's URL: the router adds the prefix itself
        // (support/path-prefix.ts), so the page it renders and the browser agree on the URL.
        if (prefix) {
          routedPrefix = prefix;
          target = hinted;
        }
        current = new Request(target, { method: request.method, headers: passed, body: request.body, duplex: "half" } as RequestInit);
        for (const [key, value] of result.headers) {
          if (key === "set-cookie") responseHeaders.append(key, value);
          else if (!key.startsWith("x-middleware-")) responseHeaders.set(key, value);
        }
        if (rewrite && target.origin === hinted.origin && target.href !== hinted.href && needsMountGuard(hinted, target, basePath)) {
          // As for a mounted document, only the server's rewrite names this
          // destination. Carry the headers the public proxy chose.
          const next = await routeHint(target, method, passed, pipeline, basePath, router, hinted);
          for (const [key, value] of next.responseHeaders) {
            if (key === "set-cookie") responseHeaders.append(key, value);
            else responseHeaders.set(key, value);
          }
          if (next.kind === "redirect" || next.kind === "answered")
            return { ...next, destination: target.pathname, responseHeaders };
          if (next.kind === "refused") return { ...next, mounted: true, responseHeaders };
          return { ...next, responseHeaders };
        }
        if (prefix && rewrite) {
          const destination = new URL(rewrite, hinted);
          if (publicFile(new Request(destination))) return refused(`${destination.pathname} is a public file`);
        }
      } else {
        const answered = proxyRedirect(result, hinted);
        const location = answered.headers.get("location");
        if (location && answered.status >= 300 && answered.status < 400) {
          for (const value of answered.headers.getSetCookie()) responseHeaders.append("set-cookie", value);
          return { kind: "redirect", redirect: `${answered.status} ${location}`, responseHeaders };
        }
        return { kind: "answered", status: answered.status, responseHeaders };
      }
    }
  }
  const beforeConfig = new URL(current.url);
  let configBeforeFiles: string | undefined;
  for (const phase of ["beforeFiles", "afterFiles"] as const) {
    if (phase === "afterFiles") {
      if (publicFile(current)) return refused(`${new URL(current.url).pathname} is a public file`);
    }
    const rules = rewriteList(rewrites, phase);
    if (phase === "afterFiles" && rules.length && staticEndpoint(router, new URL(current.url), config.basePath)) break;
    for (const rule of rules) {
      const currentUrl = new URL(current.url);
      const currentPath = requestPath(currentUrl.pathname);
      if (!currentPath || !("path" in currentPath)) return refused("rewritten outside the mount");
      const matched = matchDestination(rule, current, currentUrl, currentPath.path, config.basePath);
      if (!matched) continue;
      const target = new URL(fill(matched.destination, matched.params), hinted);
      if (target.origin !== hinted.origin) return refused(`rewritten to ${target.origin}`);
      if (target.pathname === currentUrl.pathname) {
        target.search = redirectSearch(currentUrl.searchParams, target.search);
      }
      if (phase === "beforeFiles" && !routedPrefix && current.url === request.url) configBeforeFiles = target.href;
      else configBeforeFiles = undefined;
      current = new Request(target, current);
      break;
    }
  }
  const target = new URL(current.url);
  const bare = target.origin === hinted.origin ? withoutBase(target.pathname, basePath) : null;
  if (bare === null) return refused("routed outside the app");
  const prefix = routedPrefix;
  const prefixed = prefix && !(bare === prefix || bare.startsWith(`${prefix}/`)) ? `${prefix}${bare}` : bare;
  // The config bridge already includes the prefix in routerPath. This marker can schedule a reload;
  // it cannot select a different route or grant authority to the browser's hint or cookie.
  const query = target.pathname === hinted.pathname && target.search !== hinted.search ? { pageSearch: target.search } : {};
  return { kind: "route", ...query, configRewrite: target.pathname !== beforeConfig.pathname, routerPath: prefixed, prefix, configPrefix: configPrefixOf(config, hinted, configBeforeFiles, target), headers: new Headers(current.headers), responseHeaders };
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
  // The page the browser names, routed as Next.js routes an action posted to it: next.config's redirects,
  // proxy.ts (including a stripped mount's destination), next.config's rewrites. The route that comes out
  // (under the prefix proxy.ts rewrote to, which the router adds) is what the checks match; the client names
  // only the URL it's on, and everything else is decided here, as for a document request with its cookies.
  let resolved = hinted && router ? await routeHint(hinted, request.method, headers, pipeline, basePath, router) : null;
  let hintedBare = resolved?.kind === "route" ? resolved.routerPath : null;
  let hintedMatch = hintedBare !== null && router ? exactMatch(router, hintedBare) : null;
  // The route as the router rebuilds its match. A router that matched loosely (`/ADMIN` as /admin) gets the
  // rules run again for the path it matched, which must come back to the same route: the rules never judge a
  // spelling other than the one the router serves.
  let hintedPath = hintedMatch && router ? canonicalPath(router, hintedMatch, call.origin) : null;
  // One trailing slash aside: the prefix's "/" is "/en/" (path-prefix.ts), which the router builds as "/en".
  const samePath = (a: string | null, b: string | null) => a !== null && b !== null && (a === b || a.replace(/\/$/, "") === b.replace(/\/$/, ""));
  if (hinted && router && hintedMatch && hintedPath !== null && !samePath(hintedPath, hintedBare) && resolved?.kind === "route" && resolved.routerPath === withoutBase(hinted.pathname, basePath)) {
    const spelled = new URL(basePath + (hintedPath === "/" && basePath ? "" : hintedPath) + hinted.search, call.origin);
    const again = await routeHint(spelled, request.method, headers, pipeline, basePath, router);
    const againMatch = again.kind === "route" ? exactMatch(router, again.routerPath) : null;
    if (again.kind !== "route" || againMatch?.found === hintedMatch.found) {
      resolved = again;
      hintedBare = again.kind === "route" ? again.routerPath : null;
      hintedMatch = againMatch;
      hintedPath = againMatch ? canonicalPath(router, againMatch, call.origin) : null;
    } else hintedMatch = null;
  }
  const hintedPage = hinted && hintedMatch && samePath(hintedPath, hintedBare) ? hinted : null;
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
  // The hint's page, already routed: its redirect, or what proxy.ts passed on and set, for this call.
  const fromHint = (): PageChecks => {
    if (resolved?.kind === "redirect") {
      // A router redirect can rematch the public URL to its internal path
      // and drop the mount. Follow this server-chosen location as a document.
      const redirect = resolved.destination ? resolved.redirect.replace(/^\d+ /, "reload ") : resolved.redirect;
      return { redirect, headers, responseHeaders: resolved.responseHeaders };
    }
    // proxy.ts's own answer is a whole page: a navigation loads the document, where the pipeline serves it; any
    // other call fails, as before (nothing runs either way).
    if (resolved?.kind === "answered") {
      if (routeId && hinted) return { redirect: `reload ${hinted.pathname}${hinted.search}`, headers, responseHeaders: resolved.responseHeaders };
      throw new Error(`proxy.ts answered ${resolved.status} for this server function call`);
    }
    if (resolved?.kind !== "route") throw refuse("function", `no page is served at ${hinted?.pathname ?? "no page"}`);
    const passed = new Headers(resolved.headers);
    passed.delete(PAGE_LOCATION_HEADER);
    return { redirect: null, headers: passed, responseHeaders: resolved.responseHeaders };
  };
  // An action or a helper posted to a page whose routing doesn't end at a route (an external rewrite, a public
  // file, a loop, outside the mount): there's no answer of the app's to pass on, and nothing runs.
  const notRouted = resolved?.kind === "refused" ? `${hinted?.pathname ?? ""}: ${resolved.why}` : null;
  // A page that redirects (next.config, proxy.ts) or that proxy.ts answers itself: the call gets that answer, never
  // a run, when the page it names (as the router matches it unrouted) includes the function, as before.
  const rawBranch = (): Set<string> => {
    const raw = hinted && router ? withoutBase(hinted.pathname, basePath) : null;
    // As below: a URL no page matches renders the root layout (and the not-found UI).
    const ids = raw === null || !router ? [] : (exactMatch(router, raw)?.ids ?? [ROOT_ROUTE_ID]);
    return new Set(Object.entries(pages?.routes ?? {}).filter(([, id]) => ids.includes(id)).map(([file]) => file));
  };
  let page = call;
  if (action) {
    const includedBy = pages?.actions?.[action];
    if (notRouted) throw refuse("action", `${action} was posted to a page that isn't a route (${notRouted})`);
    if (resolved?.kind === "redirect" || resolved?.kind === "answered") {
      const raw = rawBranch();
      if (includedBy?.some((file) => raw.has(file))) return fromHint();
      throw refuse("action", why(action));
    }
    if (!callerPage || !includedBy?.some((file) => pageFiles.has(file))) throw refuse("action", why(action));
    return fromHint();
  } else if (helper) {
    // A server function in a module the router ignores runs only for a page whose routes import it, as an action does.
    const importedBy = pages?.helpers?.[fn.filename ?? ""];
    if (notRouted) throw refuse("action", `${fn.filename ?? "a server function"} was called from a page that isn't a route (${notRouted})`);
    if (resolved?.kind === "redirect" || resolved?.kind === "answered") {
      const raw = rawBranch();
      if (importedBy?.some((file) => raw.has(file))) return fromHint();
      throw refuse("action", why(fn.filename ?? "a server function"));
    }
    if (!callerPage || !importedBy?.some((file) => pageFiles.has(file))) throw refuse("action", why(fn.filename ?? "a server function"));
    return fromHint();
  } else if (routeFile) {
    // A route file's function: refused, not let through as an ordinary one, when its route can't be known.
    if (!routeId) throw refuse("function", `${fn.filename} has no route id in the build's map of routes, so its call can't be checked`);
    if (!router) throw refuse("function", `the app's router isn't available to check a call of ${fn.filename}`);
    // A second rewrite needs the document pipeline. Never retry the loader
    // at its internal address. Actions and helpers remain refused above.
    if (resolved?.kind === "refused" && resolved.mounted && hinted)
      return { redirect: `reload ${hinted.pathname}${hinted.search}`, headers, responseHeaders: resolved.responseHeaders };
    const params = stringParams(fn.params);
    // The page the browser is loading redirects (as a navigation to it would): the router follows.
    if ((resolved?.kind === "redirect" || resolved?.kind === "answered") && hinted) {
      const raw = withoutBase(resolved.destination ?? hinted.pathname, basePath);
      const rawMatch = raw === null ? null : exactMatch(router, raw);
      if (rawMatch?.ids.includes(routeId) && ownParamsAgree(router.routesById[routeId], rawMatch.params, params)) return fromHint();
    }
    // A path-changing config rewrite needs the document even when both addresses match the
    // same dynamic route. The client tree may also match a page over a server-only handler.
    if (hinted && resolved?.kind === "route" && (resolved.configRewrite ||
        (hintedMatch && router.routesById[hintedMatch.found]?.options?.server?.handlers)))
      return { redirect: `reload ${hinted.pathname}${hinted.search}`, headers, responseHeaders: resolved.responseHeaders };
    // The page routes under another prefix than the browser's router adds (proxy.ts now rewrites under a new
    // prefix, the router still adds the old: a cookie changed since the page loaded): the document is loaded
    // again, where the pipeline routes it and hands the router its prefix. The client's prefix cookie decides
    // only that reload.
    if (resolved?.kind === "route" && hinted && (resolved.prefix ??
      (hintedPage && hintedMatch && router.routesById[hintedMatch.found]?.options?.staticData?.nextToStartPage ? resolved.configPrefix : null) ?? "") !== clientPrefix(request.headers.get("cookie")))
      return { redirect: `reload ${hinted.pathname}${hinted.search}`, headers, responseHeaders: resolved.responseHeaders };
    // The page under this route, with the params this route declares agreeing (the root and a layout declare fewer
    // than the page: the root's loadDocumentAttributes() on a navigation to /groups/<id>, say). The route params are
    // the resolved route's: a call whose params name another route (a cookie changed the routing since the page
    // loaded) takes the route's own URL below.
    if (hintedPage && hintedMatch?.ids.includes(routeId) && ownParamsAgree(router.routesById[routeId], hintedMatch.params, params)) {
      const checked = fromHint();
      if (resolved?.kind === "route" && resolved.pageSearch !== undefined && routeId === hintedMatch.found &&
          router.routesById[routeId]?.options?.staticData?.nextToStartPage) checked.pageSearch = resolved.pageSearch;
      return checked;
    }
    // A URL of this app no page matches renders the root layout around the 404, as under Next.js (only the root:
    // every other layout throws the root's not-found before it loads, src/start/no-page.ts). So the root route's
    // own functions run there (its loader, and the <html> attributes its beforeLoad asks for on each navigation),
    // for that URL as it was routed (proxy.ts once), as the root layout's actions do; nothing deeper does.
    if (notFoundPage && routeId === ROOT_ROUTE_ID) return fromHint();
    // A layout's data comes only with a page under it, as under Next.js: without one, nothing.
    else if (router.routesById[routeId]?.children) throw refuse("function", `${fn.filename} isn't part of the page this call came from`);
    else {
      const route = router.routesById[routeId];
      let own: string | null;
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
