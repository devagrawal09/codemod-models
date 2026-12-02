// Axum 0.7 route paths (matchit 0.7): `:name` captures up to the next `/`,
// `*name` captures the rest. There is no escape: a `:` or `*` anywhere starts
// a capture.

/** One piece of a path: literal text, or a capture. */
export type PathPart = { kind: "text"; text: string } | { kind: "param"; name: string } | { kind: "wildcard"; name: string };

/** The parts of a path. */
export function parsePath(path: string): PathPart[] {
  const parts: PathPart[] = [];
  let text = "";
  for (let i = 0; i < path.length; ) {
    const c = path[i];
    if (c === ":" || c === "*") {
      if (text) parts.push({ kind: "text", text });
      text = "";
      let end = path.indexOf("/", i + 1);
      if (end < 0) end = path.length;
      parts.push({ kind: c === ":" ? "param" : "wildcard", name: path.slice(i + 1, end) });
      i = end;
      continue;
    }
    text += c;
    i++;
  }
  if (text) parts.push({ kind: "text", text });
  return parts;
}

/** A path from parts, in Axum 0.7 syntax. */
export function formatPath(parts: PathPart[]): string {
  return parts.map((p) => (p.kind === "text" ? p.text : `${p.kind === "param" ? ":" : "*"}${p.name}`)).join("");
}

/** A path capture: `:id` is `{ name: "id", wildcard: false }`. */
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
