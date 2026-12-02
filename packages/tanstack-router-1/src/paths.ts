// Route ids and paths from file names, after TanStack Router's file-based
// routing conventions (https://tanstack.com/router/latest/docs/framework/react/routing/file-naming-conventions).
// `tsr generate` stays the source of truth for routeTree.gen.ts; these rules
// only have to agree with the `createFileRoute('<id>')` literal it writes.

export type RouteKind = "root" | "index" | "layout" | "pathless" | "page" | "lazy";

export interface RouteNaming {
  indexToken: string;
  routeToken: string;
  ignorePrefix: string;
}

export interface FileRouteId {
  /** The id `createFileRoute()` takes: `/posts/$postId`, `/posts/` for an index, `__root__` for the root. */
  id: string;
  kind: RouteKind;
  /** A `.lazy` file: its id is the route it splits. */
  lazy: boolean;
}

const ROOT_ID = "__root__";

/** Splits `a.b/[c.d]/e` at `/` and at `.` outside `[...]` escapes. */
function segmentsOf(path: string): string[] {
  const out: string[] = [];
  let current = "";
  let escaped = 0;
  for (const ch of path) {
    if (ch === "[") escaped++;
    if (ch === "]") escaped = Math.max(0, escaped - 1);
    if ((ch === "/" || ch === ".") && escaped === 0) {
      out.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out.filter((s) => s.length > 0);
}

function unescape(segment: string): string {
  return segment.replace(/\[([^\]]*)\]/g, "$1");
}

/**
 * The route a file under the routes directory defines, or null when the
 * router ignores it (its name or a directory starts with the ignore prefix,
 * or it is not a route file).
 */
export function routeIdOfFile(relative: string, naming: RouteNaming): FileRouteId | null {
  const match = /^(.*)\.(tsx|ts|jsx|js|vue)$/.exec(relative);
  if (!match) return null;
  const parts = relative.split("/");
  if (parts.some((p) => p.startsWith(".") || (naming.ignorePrefix && p.startsWith(naming.ignorePrefix)))) {
    return null;
  }
  let segments = segmentsOf(match[1]!);
  if (segments.length === 1 && segments[0] === "__root") return { id: ROOT_ID, kind: "root", lazy: false };
  let lazy = false;
  if (segments.at(-1) === "lazy") {
    lazy = true;
    segments = segments.slice(0, -1);
  }
  let kind: RouteKind = "page";
  const last = segments.at(-1);
  if (last === naming.routeToken) {
    segments = segments.slice(0, -1);
    kind = "layout";
  }
  let index = false;
  if (segments.at(-1) === naming.indexToken) {
    segments = segments.slice(0, -1);
    index = true;
    kind = "index";
  }
  const leaf = segments.at(-1);
  if (kind !== "index" && leaf && leaf.startsWith("_") && !leaf.startsWith("[")) kind = "pathless";
  const clean = segments.map(unescape);
  const id = "/" + clean.join("/") + (index && clean.length > 0 ? "/" : "");
  return { id: index && clean.length === 0 ? "/" : id, kind, lazy };
}

/** `/posts/$postId` from an id: pathless and group segments dropped, trailing `_` removed. Index ids keep their slash. */
export function fullPathOfId(id: string): string {
  if (id === ROOT_ID) return "/";
  const index = id.endsWith("/") && id !== "/";
  const own = id.split("/").filter(Boolean).at(-1);
  // A pathless layout has no path of its own, so the generator gives it none.
  if (!index && own && own.startsWith("_") && !own.startsWith("[")) return "";
  const kept = id
    .split("/")
    .filter(Boolean)
    .filter((s) => !(s.startsWith("_") && !s.startsWith("[")) && !/^\(.*\)$/.test(s))
    .map((s) => unescape(s.endsWith("_") && s !== "_" ? s.slice(0, -1) : s));
  if (kept.length === 0 && id !== "/") return index ? "/" : "";
  const path = "/" + kept.join("/");
  return index && kept.length > 0 ? path + "/" : path;
}

/** The `to` a link uses for a route: its full path without a trailing slash. */
export function toOfId(id: string): string {
  const full = fullPathOfId(id);
  return full.length > 1 && full.endsWith("/") ? full.slice(0, -1) : full;
}

/** The parameter names in an id, in order: `$postId` gives `postId`, a splat `$` gives `_splat`, `{-$lang}` gives `lang`. */
export function paramsOfId(id: string): string[] {
  const out: string[] = [];
  for (const segment of id.split("/")) {
    const s = segment.endsWith("_") ? segment.slice(0, -1) : segment;
    const optional = /^\{-\$([A-Za-z0-9_]+)\}$/.exec(s);
    if (optional) out.push(optional[1]!);
    else if (s === "$") out.push("_splat");
    else if (s.startsWith("$")) out.push(s.slice(1));
  }
  return out;
}

/** Whether `parent` contains `child` by id: a proper prefix by segments. Index ids contain nothing. */
export function isAncestorId(parent: string, child: string): boolean {
  if (parent === ROOT_ID) return child !== ROOT_ID;
  if (parent.endsWith("/")) return false;
  return child !== parent && child.startsWith(parent + "/");
}

export interface NewRouteFile {
  /** Relative to the routes directory. */
  file: string;
  id: string;
}

/**
 * The file a route path lives in, nested by directory: `/posts/$postId/edit`
 * gives `posts/$postId/edit.tsx`, `/posts/` gives `posts/index.tsx`, and
 * `layout` gives `posts/route.tsx`.
 */
export function fileForRoutePath(
  routePath: string,
  naming: RouteNaming,
  options: { layout?: boolean; lazy?: boolean; extension?: string } = {},
): NewRouteFile {
  if (!routePath.startsWith("/")) throw new Error(`route path '${routePath}' must start with '/'`);
  const ext = options.extension ?? "tsx";
  const lazy = options.lazy ? ".lazy" : "";
  const segments = routePath.split("/").filter(Boolean);
  const index = routePath.endsWith("/") || segments.length === 0;
  if (options.layout && index) throw new Error(`a layout route can't be an index route ('${routePath}')`);
  const base = index
    ? [...segments, naming.indexToken].join("/")
    : options.layout
      ? [...segments, naming.routeToken].join("/")
      : segments.join("/");
  const id = index ? (segments.length ? `/${segments.join("/")}/` : "/") : `/${segments.join("/")}`;
  return { file: `${base}${lazy}.${ext}`, id };
}
