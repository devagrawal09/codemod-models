/**
 * Express 4 path syntax (path-to-regexp 0.1): `:name`, `:name?`, `:name(regex)`,
 * `*`, and regular-expression syntax written straight into the string.
 */

/** A piece of an Express 4 path. */
export type PathToken =
  /** Literal text, unescaped. */
  | { type: "text"; value: string }
  /** Text that may be absent: `b` in `/ab?cd`, `cd` in `/ab(cd)?e`. */
  | { type: "optionalText"; value: string }
  /**
   * `:name`, with the `/` or `.` written right before it (`prefix`), its
   * `(regex)` (`pattern`, without the parentheses), `?` (`optional`) and
   * `*` (`repeat`: more segments, captured with it).
   */
  | { type: "param"; name: string; prefix: "/" | "." | ""; pattern: string | null; optional: boolean; repeat: boolean }
  /** `*`: any text, captured as `req.params[index]`. */
  | { type: "wildcard"; index: number }
  /** Other regular-expression syntax in the string (`+`, groups, classes), as written. */
  | { type: "regex"; source: string };

const TOKEN = /\\.|(\/)?(\.)?:(\w+)(\(.*?\))?(\*)?(\?)?|[.*]|\/\(/g;
const REGEX_CHARS = /[+?()[\]^$|{}]/;

/** The pieces of an Express 4 path string, in order. Adjacent text is merged. */
export function parsePath(path: string): PathToken[] {
  const tokens: PathToken[] = [];
  let unnamed = 0;
  let last = 0;
  const pushText = (value: string) => {
    if (!value) return;
    const prev = tokens.at(-1);
    if (prev?.type === "text") prev.value += value;
    else tokens.push({ type: "text", value });
  };
  const literal = (text: string) => {
    for (const piece of splitLiteral(text)) {
      if (piece.type === "text") pushText(piece.value);
      else {
        if (piece.type === "regex") unnamed += countGroups(piece.source);
        tokens.push(piece);
      }
    }
  };
  TOKEN.lastIndex = 0;
  for (let match = TOKEN.exec(path); match; match = TOKEN.exec(path)) {
    const [whole, slash, format, name, capture, star, optional] = match;
    literal(path.slice(last, match.index));
    last = match.index + whole.length;
    if (whole === "/(") {
      // `/(`: a group Express 4 makes non-capturing, up to its closing paren and quantifier.
      const end = groupEnd(path, match.index + 1);
      const source = `(?:${path.slice(match.index + 2, end)}`;
      pushText("/");
      tokens.push({ type: "regex", source });
      unnamed += countGroups(source);
      last = TOKEN.lastIndex = end;
    } else if (whole[0] === "\\") {
      pushText(whole[1]);
    } else if (whole === ".") {
      pushText(".");
    } else if (whole === "*") {
      tokens.push({ type: "wildcard", index: unnamed++ });
    } else {
      const prefix = (slash ?? "") + (format ?? "");
      tokens.push({
        type: "param",
        name,
        prefix: prefix === "/." ? "/" : (prefix as "/" | "." | ""),
        pattern: capture ? capture.slice(1, -1) : null,
        optional: !!optional,
        repeat: !!star,
      });
      if (prefix === "/.") pushText(".");
      if (capture) unnamed += countGroups(capture.slice(1, -1));
    }
  }
  literal(path.slice(last));
  return tokens;
}

/** Literal text between params, with `x?` and plain `(xyz)?` read as optional text and other regex syntax kept as regex. */
function splitLiteral(text: string): PathToken[] {
  const out: PathToken[] = [];
  let i = 0;
  let plain = "";
  const flush = () => {
    if (plain) out.push({ type: "text", value: plain });
    plain = "";
  };
  while (i < text.length) {
    const ch = text[i];
    if (!REGEX_CHARS.test(ch)) {
      // `x?`: the char before `?` is optional.
      if (text[i + 1] === "?" ) {
        flush();
        out.push({ type: "optionalText", value: ch });
        i += 2;
        continue;
      }
      plain += ch;
      i++;
      continue;
    }
    if (ch === "(") {
      const close = text.indexOf(")", i);
      const inner = close > i ? text.slice(i + 1, close) : null;
      if (inner !== null && !REGEX_CHARS.test(inner) && text[close + 1] === "?") {
        flush();
        out.push({ type: "optionalText", value: inner });
        i = close + 2;
        continue;
      }
    }
    // A quantifier applies to the char before it.
    let source = "";
    if ((ch === "+" || ch === "{") && plain) {
      source = plain.slice(-1);
      plain = plain.slice(0, -1);
    }
    flush();
    // Regex syntax runs to the end of the group or class and its quantifier.
    const j = ch === "(" || ch === "[" ? groupEnd(text, i) : quantifierEnd(text, i + 1);
    source += text.slice(i, j);
    const prev = out.at(-1);
    if (prev?.type === "regex") prev.source += source;
    else out.push({ type: "regex", source });
    i = j;
  }
  flush();
  return out;
}

/** Where the group or class opening at `start` ends, past its quantifier. */
function groupEnd(text: string, start: number): number {
  const open = text[start];
  const close = open === "(" ? ")" : "]";
  let depth = 0;
  let j = start;
  for (; j < text.length; j++) {
    if (text[j] === "\\") j++;
    else if (text[j] === open) depth++;
    else if (text[j] === close && --depth === 0) break;
  }
  return quantifierEnd(text, j + 1);
}

function quantifierEnd(text: string, j: number): number {
  if (text[j] === "{") {
    const close = text.indexOf("}", j);
    if (close > j) j = close + 1;
  }
  while (j < text.length && /[+?*]/.test(text[j])) j++;
  return j;
}

/** Capturing groups in a regex source (not `(?:`, not escaped). */
function countGroups(source: string): number {
  let n = 0;
  for (const m of source.matchAll(/\\.|\((?!\?)/g)) if (m[0] === "(") n++;
  return n;
}

/** Whether a path is plain: only text and `:name` params, nothing optional, no wildcard, no regex. */
export function isPlainPath(path: string): boolean {
  return parsePath(path).every((t) => t.type === "text" || (t.type === "param" && !t.optional && !t.pattern && !t.repeat));
}

/** The names `req.params` gets from a path: param names, then the numbers of `*` and unnamed groups. */
export function pathParams(path: string): (string | number)[] {
  const names: (string | number)[] = [];
  let n = 0;
  for (const t of parsePath(path)) {
    if (t.type === "param") names.push(t.name);
    else if (t.type === "wildcard") names.push(n++);
    else if (t.type === "regex") for (let i = countGroups(t.source); i > 0; i--) names.push(n++);
  }
  return names;
}

/** The path a mounted route answers on: a mount path and the route's own path, the way Express joins them. */
export function joinPath(...parts: string[]): string {
  let out = "";
  for (const part of parts) {
    if (!part || part === "/") continue;
    const piece = part.startsWith("/") ? part : `/${part}`;
    out = out.endsWith("/") ? out + piece.slice(1) : out + piece;
  }
  return out || "/";
}
