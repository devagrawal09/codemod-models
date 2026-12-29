
export type Router = "app" | "pages";

/**
 * A URL segment as the file system spells it:
 * - `static`: `blog`
 * - `dynamic`: `[slug]`
 * - `catchAll`: `[...slug]`
 * - `optionalCatchAll`: `[[...slug]]`
 * - `group`: `(marketing)`, left out of the URL
 * - `slot`: `@modal`, a parallel route, left out of the URL
 * - `intercept`: `(.)photo`, `(..)photo`, `(...)photo`, `(..)(..)photo`
 * - `private`: `_components`, never a route (app router only)
 */
export type SegmentKind =
  | "static"
  | "dynamic"
  | "catchAll"
  | "optionalCatchAll"
  | "group"
  | "slot"
  | "intercept"
  | "private";

export interface Segment {
  raw: string;
  kind: SegmentKind;
  /** The param name for dynamic segments, the slot or group name, else the text. */
  name: string;
}

/** App router files that make a route. */
export type AppFileKind =
  | "page"
  | "layout"
  | "template"
  | "loading"
  | "error"
  | "global-error"
  | "not-found"
  | "forbidden"
  | "unauthorized"
  | "default"
  | "route";

/** Pages router files. `page` and `api` are routes; the rest wrap every page. */
export type PagesFileKind = "page" | "api" | "app" | "document" | "error" | "404" | "500";

export type RouteFileKind = AppFileKind | PagesFileKind;

export interface RouteFile {
  router: Router;
  kind: RouteFileKind;
  /** Relative to the target, `/` separators. */
  file: string;
  /** The router's directory, relative to the target: `app`, `src/app`, `apps/web/pages`. */
  routesDir: string;
  /** The URL the file serves, or the segment it wraps: `/blog/[slug]`, `/`. */
  path: string;
  segments: Segment[];
  /** Dynamic segments' param names, outermost first. */
  params: string[];
  /** The parallel route slot the file is in (`modal` for `@modal`), else null. */
  slot: string | null;
}

export const APP_FILE_KINDS: readonly AppFileKind[] = [
  "page",
  "layout",
  "template",
  "loading",
  "error",
  "global-error",
  "not-found",
  "forbidden",
  "unauthorized",
  "default",
  "route",
];

export const DEFAULT_PAGE_EXTENSIONS: readonly string[] = ["tsx", "ts", "jsx", "js"];

export function parseSegment(raw: string): Segment {
  let match: RegExpMatchArray | null;
  if ((match = raw.match(/^\[\[\.\.\.(.+)\]\]$/))) {
    return { raw, kind: "optionalCatchAll", name: match[1] };
  }
  if ((match = raw.match(/^\[\.\.\.(.+)\]$/))) return { raw, kind: "catchAll", name: match[1] };
  if ((match = raw.match(/^\[(.+)\]$/))) return { raw, kind: "dynamic", name: match[1] };
  if ((match = raw.match(/^(\(\.\.\)\(\.\.\)|\(\.{1,3}\))(.+)$/))) {
    return { raw, kind: "intercept", name: match[2] };
  }
  if ((match = raw.match(/^\((.+)\)$/))) return { raw, kind: "group", name: match[1] };
  if (raw.startsWith("@")) return { raw, kind: "slot", name: raw.slice(1) };
  if (raw.startsWith("_")) return { raw, kind: "private", name: raw };
  return { raw, kind: "static", name: raw.replace(/^%5F/i, "_") };
}

/** The segments that actually match the URL, after removing groups and resolving interceptions. */
function urlSegments(segments: readonly Segment[]): Segment[] {
  const parts: Segment[] = [];
  let intercepted = false;
  for (const segment of segments) {
    if (segment.kind === "group" || segment.kind === "slot") continue;
    if (segment.kind === "intercept" && !intercepted) {
      intercepted = true;
      const marker = segment.raw.slice(0, -segment.name.length);
      const levels = marker === "(...)" ? parts.length : marker === "(..)(..)" ? 2 : marker === "(..)" ? 1 : 0;
      if (parts.length < levels) throw new Error(`Invalid interception route: ${segment.raw} cannot go up ${levels} URL segments`);
      parts.splice(parts.length - levels, levels);
      parts.push(parseSegment(segment.name));
    } else if (segment.kind === "intercept") {
      parts.push({ raw: segment.raw, kind: "static", name: segment.raw });
    } else parts.push(segment);
  }
  return parts;
}

/** The URL path segments spell, as Next.js writes it in its docs and route types. */
export function urlPath(segments: readonly Segment[]): string {
  return "/" + urlSegments(segments).map((s) => s.kind === "static" ? s.name : s.raw).join("/");
}

function paramsOf(segments: readonly Segment[]): string[] {
  return segments
    .filter((s) => s.kind === "dynamic" || s.kind === "catchAll" || s.kind === "optionalCatchAll")
    .map((s) => s.name);
}

function splitExtension(
  file: string,
  pageExtensions: readonly string[],
): { stem: string; ext: string } | null {
  for (const ext of [...pageExtensions].sort((a, b) => b.length - a.length)) {
    if (file.endsWith("." + ext)) return { stem: file.slice(0, -(ext.length + 1)), ext };
  }
  return null;
}

/**
 * The app router file `file` is, or null. `routesDir` is the app directory
 * relative to the target (`app`, `src/app`).
 */
export function appRouteFile(
  file: string,
  routesDir: string,
  pageExtensions: readonly string[] = DEFAULT_PAGE_EXTENSIONS,
): RouteFile | null {
  if (!file.startsWith(routesDir + "/")) return null;
  const split = splitExtension(file.slice(routesDir.length + 1), pageExtensions);
  if (!split) return null;
  const parts = split.stem.split("/");
  const name = parts.pop()!;
  if (!(APP_FILE_KINDS as readonly string[]).includes(name)) return null;
  const segments = parts.map(parseSegment);
  if (segments.some((s) => s.kind === "private")) return null;
  if (name === "global-error" && segments.length > 0) return null;
  const slot = [...segments].reverse().find((s) => s.kind === "slot")?.name ?? null;
  return {
    router: "app",
    kind: name as AppFileKind,
    file,
    routesDir,
    path: urlPath(segments),
    segments,
    params: paramsOf(urlSegments(segments)),
    slot,
  };
}

const PAGES_SPECIAL: Record<string, PagesFileKind> = {
  _app: "app",
  _document: "document",
  _error: "error",
  "404": "404",
  "500": "500",
};

/** The pages router file `file` is, or null. `routesDir` is `pages` or `src/pages`. */
export function pagesRouteFile(
  file: string,
  routesDir: string,
  pageExtensions: readonly string[] = DEFAULT_PAGE_EXTENSIONS,
): RouteFile | null {
  if (!file.startsWith(routesDir + "/")) return null;
  const split = splitExtension(file.slice(routesDir.length + 1), pageExtensions);
  if (!split) return null;
  const parts = split.stem.split("/");
  if (parts.length === 1 && PAGES_SPECIAL[parts[0]]) {
    const kind = PAGES_SPECIAL[parts[0]];
    const path = kind === "404" || kind === "500" ? "/" + kind : "/";
    return { router: "pages", kind, file, routesDir, path, segments: [], params: [], slot: null };
  }
  if (parts.at(-1) === "index") parts.pop();
  // Pages Router has dynamic routes, but no App Router groups, slots or private folders.
  const segments = parts.map((raw) => {
    const segment = parseSegment(raw);
    return ["dynamic", "catchAll", "optionalCatchAll"].includes(segment.kind) ? segment : { raw, name: raw, kind: "static" as const };
  });
  return {
    router: "pages",
    kind: segments[0]?.raw === "api" ? "api" : "page",
    file,
    routesDir,
    path: urlPath(segments),
    segments,
    params: paramsOf(segments),
    slot: null,
  };
}

/**
 * Where a pages router page or API route goes in the app router:
 * `pages/blog/[slug].tsx` to `app/blog/[slug]/page.tsx`, `pages/api/users.ts`
 * to `app/api/users/route.ts`. Null for `_app`, `_document`, `_error`, `404`
 * and `500`, which become layouts and special files, not one file each.
 */
export function appPathForPagesFile(route: RouteFile, appDir: string): string | null {
  if (route.router !== "pages" || (route.kind !== "page" && route.kind !== "api")) return null;
  const ext = route.file.slice(route.file.lastIndexOf(".") + 1);
  const dir = route.segments.map((s) => s.raw).join("/");
  const base = route.kind === "api" ? "route" : "page";
  const routeExt = route.kind === "api" ? ext.replace(/x$/, "") : ext;
  return [appDir, dir, `${base}.${routeExt}`].filter(Boolean).join("/");
}

/** How specific a route is, for picking the route an href goes to (higher wins). */
function rank(segments: readonly Segment[]): number[] {
  return urlSegments(segments)
    .map((s) => (s.kind === "static" ? 3 : s.kind === "dynamic" ? 2 : 1));
}

/** Whether `href`'s path (no query or hash) is a URL `route` serves. */
export function routeMatches(route: Pick<RouteFile, "segments">, href: string): boolean {
  const path = href.split(/[?#]/)[0];
  const parts = path.split("/").filter(Boolean);
  const segments = urlSegments(route.segments);
  let i = 0;
  for (const s of segments) {
    if (s.kind === "catchAll") return parts.length > i;
    if (s.kind === "optionalCatchAll") return true;
    if (i >= parts.length) return false;
    if (s.kind === "static") {
      try {
        if (decodeURIComponent(parts[i]) !== s.name) return false;
      } catch {
        return false;
      }
    }
    i++;
  }
  return i === parts.length;
}

/** The route `href` goes to, the most specific first as Next.js picks; null when none. */
export function routeForHref<R extends Pick<RouteFile, "segments">>(
  routes: readonly R[],
  href: string,
): R | null {
  const matching = routes.filter((route) => routeMatches(route, href));
  matching.sort((a, b) => {
    const [ra, rb] = [rank(a.segments), rank(b.segments)];
    for (let i = 0; i < Math.max(ra.length, rb.length); i++) {
      const diff = (rb[i] ?? 0) - (ra[i] ?? 0);
      if (diff) return diff;
    }
    return 0;
  });
  return matching[0] ?? null;
}

/**
 * `href` with the route at `from` moved to `to` (both URL paths as files
 * spell them: `/blog/[slug]`), or null when `href` is not under `from`.
 * Dynamic segments carry their values over by name; the rest of the path
 * (sub-routes), the query and the hash are kept.
 *
 * ```ts
 * movedHref("/blog/hello?x=1", "/blog/[slug]", "/posts/[slug]"); // "/posts/hello?x=1"
 * ```
 */
export function movedHref(href: string, from: string, to: string): string | null {
  const [, path, rest] = href.match(/^([^?#]*)(.*)$/)!;
  const parts = path.split("/").filter(Boolean);
  const fromSegments = from.split("/").filter(Boolean).map(parseSegment);
  const values: Record<string, string> = {};
  let i = 0;
  for (const segment of fromSegments) {
    if (segment.kind === "catchAll" || segment.kind === "optionalCatchAll") {
      if (segment.kind === "catchAll" && i >= parts.length) return null;
      values[segment.name] = parts.slice(i).join("/");
      i = parts.length;
      continue;
    }
    if (i >= parts.length) return null;
    if (segment.kind === "static" && parts[i] !== segment.name) return null;
    if (segment.kind === "dynamic") values[segment.name] = parts[i];
    i++;
  }
  const out: string[] = [];
  for (const segment of to.split("/").filter(Boolean).map(parseSegment)) {
    if (segment.kind === "static") out.push(segment.raw);
    else if (segment.kind === "group" || segment.kind === "slot") continue;
    else if (!(segment.name in values)) {
      throw new Error(
        `moving ${from} to ${to}: ${segment.raw} has no matching segment in ${from}, so ${href} has no value for it`,
      );
    } else if (values[segment.name]) out.push(values[segment.name]);
  }
  out.push(...parts.slice(i));
  const trailing = path.endsWith("/") && out.length > 0 ? "/" : "";
  return "/" + out.join("/") + trailing + rest;
}

/** The file system directory of the route at URL-ish `path` under `routesDir`, keeping groups as given. */
export function routeDir(routesDir: string, path: string): string {
  const parts = path.split("/").filter(Boolean);
  return [routesDir, ...parts].join("/");
}

/** `specifier` relative from `fromFile`'s directory to `toFile`, without the extension. */
export function relativeSpecifier(fromFile: string, toFile: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFile.replace(/\.(tsx?|jsx?|mts|cts|mjs|cjs)$/, "").split("/");
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.length - common;
  const rest = to.slice(common).join("/");
  return (up === 0 ? "./" : "../".repeat(up)) + rest;
}
