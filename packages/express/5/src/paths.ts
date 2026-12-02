// Express 5's path syntax, from path-to-regexp 8 (through router 2).

/** A piece of an Express 5 path. */
export type PathToken =
  /** Literal text, unescaped (`\\:` in the source is `:` here). */
  | { type: "text"; value: string }
  /** `:name`: one segment, into `req.params.name` (a string). */
  | { type: "param"; name: string }
  /** `*name`: one or more segments, into `req.params.name` (an array of segments). */
  | { type: "wildcard"; name: string }
  /** `{...}`: optional; matches with or without its contents. */
  | { type: "group"; tokens: PathToken[] };

const ID_START = /^[$_\p{ID_Start}]$/u;
const ID_CONTINUE = /^[$‌‍\p{ID_Continue}]$/u;
const ID = /^[$_\p{ID_Start}][$‌‍\p{ID_Continue}]*$/u;

/**
 * Read a path as Express 5 does. Throws, as Express would when the route is
 * added, on `(`, `)`, `[`, `]`, `+`, `?`, `!`, an unmatched `{` or `}`, or a
 * `:` / `*` without a name.
 */
export function parsePath(path: string): PathToken[] {
  const chars = [...path];
  let index = 0;
  const fail = (message: string): never => {
    throw new Error(`"${path}" is not an Express 5 path: ${message}`);
  };
  const consumeUntil = (end: string): PathToken[] => {
    const out: PathToken[] = [];
    let text = "";
    const flush = () => {
      if (text) out.push({ type: "text", value: text });
      text = "";
    };
    while (index < chars.length) {
      const c = chars[index++];
      if (c === end) {
        flush();
        return out;
      }
      if (c === "\\") {
        if (index === chars.length) fail(`unexpected end after \\ at ${index}`);
        text += chars[index++];
        continue;
      }
      if (c === ":" || c === "*") {
        let name = "";
        if (ID_START.test(chars[index] ?? "")) {
          do name += chars[index++];
          while (ID_CONTINUE.test(chars[index] ?? ""));
        } else if (chars[index] === '"') {
          const start = index;
          let closed = false;
          while (index < chars.length) {
            if (chars[++index] === '"') {
              index++;
              closed = true;
              break;
            }
            if (chars[index] === "\\") index++;
            name += chars[index] ?? "";
          }
          if (!closed) fail(`unterminated quote at ${start}`);
        }
        if (!name) fail(`${c} without a name at ${index - 1}`);
        flush();
        out.push({ type: c === ":" ? "param" : "wildcard", name });
        continue;
      }
      if (c === "{") {
        flush();
        out.push({ type: "group", tokens: consumeUntil("}") });
        continue;
      }
      if ("}()[]+?!".includes(c)) fail(`unexpected ${c} at ${index - 1}`);
      text += c;
    }
    if (end) fail(`missing ${end}`);
    flush();
    return out;
  };
  return consumeUntil("");
}

const escapeText = (text: string) => text.replace(/[{}()[\]+?!:*\\]/g, "\\$&");
const name = (n: string) => (ID.test(n) ? n : JSON.stringify(n));

/** Write tokens back as an Express 5 path, escaping text that would read as syntax. */
export function formatPath(tokens: PathToken[]): string {
  return tokens
    .map((t) => {
      if (t.type === "text") return escapeText(t.value);
      if (t.type === "param") return `:${name(t.name)}`;
      if (t.type === "wildcard") return `*${name(t.name)}`;
      return `{${formatPath(t.tokens)}}`;
    })
    .join("");
}

/** The `req.params` names a path gives, in order, with whether each is optional (inside `{}`) and whether it is a wildcard (an array). */
export function pathParams(path: string): { name: string; optional: boolean; wildcard: boolean }[] {
  const out: { name: string; optional: boolean; wildcard: boolean }[] = [];
  const walk = (tokens: PathToken[], optional: boolean) => {
    for (const t of tokens) {
      if (t.type === "group") walk(t.tokens, true);
      else if (t.type !== "text") out.push({ name: t.name, optional, wildcard: t.type === "wildcard" });
    }
  };
  walk(parsePath(path), false);
  return out;
}

/** Whether a path is only text and `:params` (no wildcards or optional groups). */
export function isPlainPath(path: string): boolean {
  try {
    return parsePath(path).every((t) => t.type === "text" || t.type === "param");
  } catch {
    return false;
  }
}

/** Join a mount path and a path under it the way Express does (`/api` + `/users` = `/api/users`, `/` + `/x` = `/x`). */
export function joinPath(...parts: string[]): string {
  let out = "";
  for (const part of parts) {
    if (!part || part === "/") continue;
    const piece = part.startsWith("/") ? part : `/${part}`;
    out = out.endsWith("/") ? out + piece.slice(1) : out + piece;
  }
  return out || "/";
}
