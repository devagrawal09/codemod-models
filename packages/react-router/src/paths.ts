// Route patterns, URLs and file-route names: plain strings, no engine.

const MODULE_EXTENSIONS = /\.(tsx|ts|jsx|js|mdx|md)$/;

/** A flat-routes file (or folder) name split into segments, as React Router's `flatRoutes()` and Remix 2 read it. */
export interface FlatName {
  /** `routes/users.$id`: the route id, without extension or folder module name. */
  id: string;
  /** `users.$id`: what nesting is decided on. */
  name: string;
  /** Pattern segments (`:id`, `*`, `files?`), pathless ones included. */
  segments: string[];
  /** Segments as written (`$id`, `_auth`, `users_`). */
  raw: string[];
  index: boolean;
}

/**
 * The route a file under the routes directory defines, or null for a file
 * that is not a route module (`users.$id/utils.ts`, `README.md`).
 * `rel` is relative to the routes directory: `users.$id.tsx`, `users.$id/route.tsx`.
 */
export function flatName(rel: string, prefix = "routes"): FlatName | null {
  const parts = rel.split("/");
  let name: string;
  if (parts.length === 1) {
    if (!MODULE_EXTENSIONS.test(rel)) return null;
    name = rel.replace(MODULE_EXTENSIONS, "");
  } else if (parts.length === 2 && /^(route|index)\.(tsx|ts|jsx|js|mdx|md)$/.test(parts[1])) {
    name = parts[0];
  } else return null;
  const { segments, raw } = splitFlat(name);
  return { id: `${prefix}/${name}`, name, segments, raw, index: raw[raw.length - 1] === "_index" };
}

function splitFlat(name: string): { segments: string[]; raw: string[] } {
  const segments: string[] = [];
  const raw: string[] = [];
  let segment = "";
  let rawSegment = "";
  let escaped = false;
  let optional = false;
  const push = () => {
    if (!rawSegment) throw new Error(`flat route name "${name}" has an empty segment`);
    segments.push(segment);
    raw.push(rawSegment);
    segment = "";
    rawSegment = "";
    optional = false;
  };
  for (let i = 0; i < name.length; i++) {
    const char = name[i];
    if (escaped) {
      rawSegment += char;
      if (char === "]") escaped = false;
      else segment += char;
      continue;
    }
    if (char === "[") {
      escaped = true;
      rawSegment += char;
      continue;
    }
    if (char === ".") {
      push();
      continue;
    }
    rawSegment += char;
    if (char === "(" && !segment) {
      optional = true;
      continue;
    }
    if (char === ")" && optional) {
      segment += "?";
      continue;
    }
    if (char === "$" && !segment) {
      const rest = name.slice(i + 1).split(/[.)]/)[0];
      if (!rest) segment = "*";
      else segment = ":";
      continue;
    }
    segment += char;
  }
  if (rawSegment) push();
  return { segments, raw };
}

/** The URL pattern a flat name gives, from the app root: `/users/:id`; `/` for the root index. */
export function flatPath(flat: FlatName): string {
  const out: string[] = [];
  const segments = flat.index ? flat.segments.slice(0, -1) : flat.segments;
  segments.forEach((segment, i) => {
    const raw = flat.raw[i];
    if (raw.startsWith("_")) return;
    out.push(raw.endsWith("_") && segment.endsWith("_") ? segment.slice(0, -1) : segment);
  });
  return "/" + out.join("/");
}

/** The flat route that `flat` nests in: the longest other name it starts with, followed by a dot. */
export function flatParent(flat: FlatName, all: readonly FlatName[]): FlatName | null {
  let best: FlatName | null = null;
  for (const other of all) {
    if (other === flat || other.index) continue;
    if (flat.name.startsWith(other.name + ".") && (!best || other.name.length > best.name.length))
      best = other;
  }
  return best;
}

/**
 * The flat file name for a full URL pattern: `/users/:id/edit` gives
 * `users.$id.edit`, `/` gives `_index`. Characters a flat name reads
 * specially are escaped with brackets.
 */
export function flatFileName(path: string, options: { index?: boolean } = {}): string {
  const segments = splitPath(path).map((segment) => {
    if (segment === "*") return "$";
    const optional = segment.endsWith("?");
    const bare = optional ? segment.slice(0, -1) : segment;
    let text = bare.startsWith(":") ? `$${bare.slice(1)}` : escapeFlat(bare);
    return optional ? `(${text})` : text;
  });
  if (options.index || segments.length === 0) segments.push("_index");
  return segments.join(".");
}

function escapeFlat(segment: string): string {
  return /^[_$(]|[.[\]]|_$/.test(segment) ? `[${segment}]` : segment;
}

/** `/users/:id` → `["users", ":id"]`. */
export function splitPath(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/** A child path joined to its parent's: `joinPaths("/users", ":id")` is `/users/:id`; an absolute child stays. */
export function joinPaths(parent: string, child: string | null): string {
  if (child == null || child === "") return parent || "/";
  if (child.startsWith("/")) return normalize(child);
  return normalize(`${parent.replace(/\/$/, "")}/${child}`);
}

function normalize(path: string): string {
  const joined = "/" + splitPath(path).join("/");
  return joined;
}

/** Param names a pattern declares, in order: `/files/:id/*` gives `["id", "*"]`. */
export function patternParams(path: string): string[] {
  return splitPath(path).flatMap((segment) => {
    if (segment === "*") return ["*"];
    if (segment.startsWith(":")) return [segment.slice(1).replace(/\?$/, "")];
    return [];
  });
}

/** A pattern with one param renamed: `renameParamIn("/u/:id", "id", "userId")` is `/u/:userId`. */
export function renameParamIn(path: string, from: string, to: string): string {
  return path.replace(new RegExp(`(^|/):${escapeRegExp(from)}(\\??)(?=/|$)`), `$1:${to}$2`);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Starts an unknown part of a URL (a template literal's `${...}`, written `\0<index>\u0001`). */
const HOLE = "\u0000";

/** How specific a pattern is, as React Router ranks matches: static beats dynamic beats splat. */
export function rankPattern(path: string, index = false): number {
  const segments = splitPath(path);
  let score = segments.length;
  if (segments.includes("*")) score -= 2;
  if (index) score += 2;
  for (const segment of segments) {
    if (segment === "*") continue;
    score += segment.startsWith(":") ? 3 : 10;
  }
  return score;
}

function expandOptional(path: string): string[] {
  let variants = [""];
  for (const segment of splitPath(path)) {
    if (segment.endsWith("?")) {
      const bare = segment.slice(0, -1);
      variants = variants.flatMap((v) => [v, `${v}/${bare}`]);
    } else variants = variants.map((v) => `${v}/${segment}`);
  }
  return variants.map((v) => v || "/");
}

/**
 * Whether `url` (query and hash dropped) can be matched by `pattern`, and
 * the param values it gives as written. A segment with an unknown part
 * matches only a dynamic segment.
 */
export function matchUrl(pattern: string, url: string): Record<string, string> | null {
  const clean = url.split(/[?#]/)[0];
  const urlSegments = splitPath(clean);
  for (const variant of expandOptional(pattern)) {
    const params = matchSegments(splitPath(variant), urlSegments);
    if (params) return params;
  }
  return null;
}

function matchSegments(pattern: string[], url: string[]): Record<string, string> | null {
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const segment = pattern[i];
    if (segment === "*") {
      params["*"] = url.slice(i).join("/");
      return params;
    }
    const value = url[i];
    if (value === undefined) return null;
    if (segment.startsWith(":")) {
      params[segment.slice(1).replace(/\?$/, "")] = value;
      continue;
    }
    if (value.includes(HOLE) || value.toLowerCase() !== segment.toLowerCase()) return null;
  }
  return url.length === pattern.length ? params : null;
}

/** The best-ranked pattern that matches `url`, as React Router picks it, or null. */
export function bestMatch<T extends { fullPath: string; index?: boolean }>(
  candidates: readonly T[],
  url: string,
): { route: T; params: Record<string, string> } | null {
  let best: { route: T; params: Record<string, string>; rank: number } | null = null;
  for (const route of candidates) {
    const params = matchUrl(route.fullPath, url);
    if (!params) continue;
    const rank = rankPattern(route.fullPath, route.index);
    if (!best || rank > best.rank) best = { route, params, rank };
  }
  return best && { route: best.route, params: best.params };
}

/**
 * `url` with the part `oldPattern` matched rewritten for `newPattern`, params
 * carried by name: `/users/42/edit` from `/users/:id` to `/members/:id`
 * gives `/members/42/edit`. Null when `oldPattern` doesn't match the start
 * of `url`, or `newPattern` needs a param `oldPattern` didn't capture.
 */
export function rewriteUrl(url: string, oldPattern: string, newPattern: string): string | null {
  const [pathPart, ...rest] = url.split(/(?=[?#])/);
  const segments = splitPath(pathPart);
  const oldSegments = splitPath(oldPattern);
  if (oldSegments.includes("*") || oldSegments.some((s) => s.endsWith("?"))) {
    const params = matchUrl(oldPattern, pathPart);
    if (!params) return null;
    return fill(newPattern, params) + rest.join("");
  }
  const head = segments.slice(0, oldSegments.length);
  const params = matchSegments(oldSegments, head);
  if (!params) return null;
  const filled = fill(newPattern, params);
  if (filled == null) return null;
  const tail = segments.slice(oldSegments.length);
  const joined = [filled.replace(/\/$/, ""), ...tail].join("/") || "/";
  return (pathPart.startsWith("/") ? joined : joined.replace(/^\//, "")) + rest.join("");
}

function fill(pattern: string, params: Record<string, string>): string | null {
  const out: string[] = [];
  for (const segment of splitPath(pattern)) {
    if (segment === "*") {
      if (params["*"] === undefined) return null;
      if (params["*"]) out.push(params["*"]);
      continue;
    }
    if (segment.startsWith(":")) {
      const optional = segment.endsWith("?");
      const name = segment.slice(1).replace(/\?$/, "");
      const value = params[name];
      if (value === undefined) {
        if (optional) continue;
        return null;
      }
      out.push(value);
      continue;
    }
    out.push(segment.replace(/\?$/, ""));
  }
  return "/" + out.join("/");
}
