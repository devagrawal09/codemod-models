// React Router 5 path patterns (path-to-regexp 1.x): the subset the model
// matches by itself, and which patterns fall outside it.

/** What a route pattern holds besides plain segments and `:params`. */
export type PathFeature = "optional" | "wildcard" | "regexp" | "relative";

/** A pattern's segments: `/users/:id` is `["users", ":id"]`. */
export function splitPath(path: string): string[] {
  return path.split("/").filter((s) => s.length > 0);
}

/** The params a pattern declares: `/users/:id/:tab?` is `["id", "tab"]`; `*` is `"0"`, as v5 numbers unnamed groups. */
export function patternParams(path: string): string[] {
  const out: string[] = [];
  let unnamed = 0;
  for (const segment of splitPath(path)) {
    const named = /^:([A-Za-z_$][\w$]*)/.exec(segment);
    if (named) out.push(named[1]);
    else if (segment.includes("*") || segment.includes("(")) out.push(String(unnamed++));
  }
  return out;
}

/** The syntax in `path` beyond static segments and required `:params`. Empty for a simple path. */
export function pathFeatures(path: string): PathFeature[] {
  const out = new Set<PathFeature>();
  if (!path.startsWith("/")) out.add("relative");
  for (const segment of splitPath(path)) {
    if (segment.includes("(")) out.add("regexp");
    else if (segment.includes("*")) out.add("wildcard");
    else if (/^:[A-Za-z_$][\w$]*[?+*]$/.test(segment)) out.add("optional");
    else if (segment.startsWith(":") ? !/^:[A-Za-z_$][\w$]*$/.test(segment) : !/^[\w.~-]+$/.test(segment) || segment === "." || segment === "..")
      out.add("regexp");
  }
  return [...out];
}

/** Whether `path` is only static segments and required `:params`, absolute: what the model matches exactly. */
export function isSimplePath(path: string): boolean {
  return pathFeatures(path).length === 0;
}

export interface MatchOptions {
  exact?: boolean;
  strict?: boolean;
  sensitive?: boolean;
}

/**
 * Whether React Router 5 matches `url` against a simple pattern: segment by
 * segment, `:param` taking any one segment, the whole URL with `exact`,
 * else a prefix ending at a segment boundary. Null for a pattern that
 * isn't simple.
 */
export function matchesUrl(path: string | null, url: string, options: MatchOptions = {}): boolean | null {
  if (path === null) return true;
  if (!isSimplePath(path)) return null;
  const pattern = splitPath(path);
  const pathname = url.split(/[?#]/)[0];
  const segments = splitPath(pathname);
  if (segments.length < pattern.length) return false;
  if (options.exact && segments.length !== pattern.length) return false;
  if (options.strict && path.endsWith("/") !== pathname.endsWith("/") && options.exact) return false;
  return pattern.every((p, i) => p.startsWith(":") || (options.sensitive ? p === segments[i] : p.toLowerCase() === segments[i].toLowerCase()));
}

/**
 * Whether some URL matches both patterns, as React Router 5 matches them
 * (`exact` or as a prefix). A null path matches every URL. Null when a
 * pattern isn't simple, so the answer would be a guess.
 */
export function patternsOverlap(a: { path: string | null; exact: boolean }, b: { path: string | null; exact: boolean }): boolean | null {
  if (a.path === null || b.path === null) return true;
  if (!isSimplePath(a.path) || !isSimplePath(b.path)) return null;
  const aa = splitPath(a.path);
  const bb = splitPath(b.path);
  if (aa.length !== bb.length) {
    const shorter = aa.length < bb.length ? a : b;
    if (shorter.exact) return false;
  }
  const n = Math.min(aa.length, bb.length);
  for (let i = 0; i < n; i++) {
    if (aa[i].startsWith(":") || bb[i].startsWith(":")) continue;
    if (aa[i].toLowerCase() !== bb[i].toLowerCase()) return false;
  }
  return true;
}
