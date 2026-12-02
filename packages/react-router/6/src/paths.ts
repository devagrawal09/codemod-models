// Route patterns and URLs: plain strings, no engine.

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
