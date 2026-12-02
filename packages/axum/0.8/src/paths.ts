// Axum 0.8 route paths (matchit 0.8): `{name}` captures a segment (or the
// part of one between a prefix and a suffix), `{*name}` captures the rest.
// `{{` and `}}` are literal braces; `:` and `*` are plain text.

/** One piece of a path: literal text, or a capture. */
export type PathPart = { kind: "text"; text: string } | { kind: "param"; name: string } | { kind: "wildcard"; name: string };

/** The parts of a path. Throws on an unclosed `{`. */
export function parsePath(path: string): PathPart[] {
  const parts: PathPart[] = [];
  let text = "";
  for (let i = 0; i < path.length; ) {
    if (path.startsWith("{{", i) || path.startsWith("}}", i)) {
      text += path[i];
      i += 2;
      continue;
    }
    if (path[i] === "{") {
      const end = path.indexOf("}", i);
      if (end < 0) throw new Error(`parsePath(): \`{\` without \`}\` in ${JSON.stringify(path)}`);
      if (text) parts.push({ kind: "text", text });
      text = "";
      const inner = path.slice(i + 1, end);
      parts.push(inner.startsWith("*") ? { kind: "wildcard", name: inner.slice(1) } : { kind: "param", name: inner });
      i = end + 1;
      continue;
    }
    text += path[i++];
  }
  if (text) parts.push({ kind: "text", text });
  return parts;
}

/** A path from parts, in Axum 0.8 syntax: braces in text are doubled. */
export function formatPath(parts: PathPart[]): string {
  return parts.map((p) => (p.kind === "text" ? p.text.replace(/[{}]/g, (c) => c + c) : p.kind === "param" ? `{${p.name}}` : `{*${p.name}}`)).join("");
}

/** A path capture: `{id}` is `{ name: "id", wildcard: false }`. */
export interface PathParam {
  name: string;
  wildcard: boolean;
}

/** The captures in a path, in order. */
export function paramsOf(path: string): PathParam[] {
  return parsePath(path).flatMap((p) => (p.kind === "text" ? [] : [{ name: p.name, wildcard: p.kind === "wildcard" }]));
}

/** Two paths joined as `nest` joins them: `/api` + `/users` → `/api/users`, `/api` + `/` → `/api`. */
export function joinPaths(prefix: string, path: string): string {
  const base = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  if (path === "/" || path === "") return base || "/";
  return `${base}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * Segments Axum 0.8 refuses at startup: one starting with `:` or `*`
 * (unless the router calls `without_v07_checks()`).
 */
export function rejectedSegments(path: string): string[] {
  return path.split("/").filter((s) => s.startsWith(":") || s.startsWith("*"));
}
