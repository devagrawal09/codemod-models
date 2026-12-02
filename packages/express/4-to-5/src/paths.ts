// Express 4 paths to Express 5 paths, keeping what each request matches and
// what req.params gets.
import { parsePath as parse4, pathRegExp, type PathRegExpOptions } from "@codemod-models/express-4";
import { formatPath, parsePath as parse5, type PathToken as Token5 } from "@codemod-models/express-5";

/**
 * How a handler reads a `req.params` key after the path moved to Express 5:
 * the key becomes the wildcard `name`, an array of segments, so Express 4's
 * string is `segments.join("/")`; `optional` when the wildcard may be absent
 * (Express 4 gave `""`); `slash` when Express 4's value started with `/`.
 */
export interface ParamRead {
  name: string;
  optional: boolean;
  slash: boolean;
}

export type PathPlan =
  /** Express 5 reads the path the same way. */
  | { kind: "same" }
  /** A new path string; `reads` says how to read the keys whose values changed, by Express 4 key (`"0"`, `"file"`). */
  | { kind: "string"; path: string; reads: Record<string, ParamRead> }
  /**
   * A RegExp literal matching exactly what Express 4 matched, with named
   * groups for named params, so `req.params` keeps its keys and values. For
   * paths Express 5's syntax can't say: `:id(\\d+)`, `:path*`, `ab+c`, groups.
   */
  | { kind: "regexp"; literal: string; why: string };

/** Param patterns that match any text a path can hold (paths have no newlines). */
const ANY_TEXT = /^(?:\.|\[\^\]|\[(?:\\d\\D|\\D\\d|\\s\\S|\\S\\s|\\w\\W|\\W\\w)\])(?:\*|\{0,\})$/;

/** Express 5 path tokens for an Express 4 path, with reads for the keys whose values change, or why it needs a RegExp. */
function toTokens(path: string): { tokens: Token5[]; reads: Record<string, ParamRead> } | { why: string } {
  const tokens4 = parse4(path);
  const taken = new Set(tokens4.flatMap((t) => (t.type === "param" ? [t.name] : [])));
  const fresh = () => {
    let name = "splat";
    for (let i = 2; taken.has(name); i++) name = `splat${i}`;
    taken.add(name);
    return name;
  };
  const tokens: Token5[] = [];
  const reads: Record<string, ParamRead> = {};
  const text = (value: string) => {
    const last = tokens.at(-1);
    if (last?.type === "text") last.value += value;
    else if (value) tokens.push({ type: "text", value });
  };
  for (const t of tokens4) {
    if (t.type === "text") text(t.value);
    else if (t.type === "optionalText") {
      if (t.index !== null) return { why: `\`(${t.value})?\` captures req.params[${t.index}]` };
      tokens.push({ type: "group", tokens: [{ type: "text", value: t.value }] });
    } else if (t.type === "wildcard") {
      const name = fresh();
      // `*` alone matches the whole path: `/{*splat}`, with Express 4's leading slash put back.
      if (path === "*") {
        text("/");
        reads[String(t.index)] = { name, optional: true, slash: true };
      } else reads[String(t.index)] = { name, optional: true, slash: false };
      tokens.push({ type: "group", tokens: [{ type: "wildcard", name }] });
    } else if (t.type === "param") {
      if (t.repeat) return { why: `\`:${t.name}*\` takes one segment into req.params.${t.name} and the rest into req.params[${t.restIndex}]` };
      // `(*)`, and patterns that match any text in a path (`.*`, `[\d\D]{0,}`): a wildcard.
      if (t.pattern === "*" || ANY_TEXT.test(t.pattern ?? "")) {
        // `:file(*)`: Express 4 reads it as `(.*)`, any text, possibly empty.
        if (!/^[A-Za-z_$][\w$]*$/.test(t.name)) return { why: `\`:${t.name}\` is not a name Express 5 can read as a wildcard` };
        reads[t.name] = { name: t.name, optional: true, slash: false };
        // The prefix is required unless the param is optional (`:file(*)?`), as in Express 4.
        if (t.prefix && !t.optional) text(t.prefix);
        const inner: Token5[] = t.prefix && t.optional ? [{ type: "text", value: t.prefix }, { type: "wildcard", name: t.name }] : [{ type: "wildcard", name: t.name }];
        tokens.push({ type: "group", tokens: inner });
        // The `(.*)` Express 4 builds is a second, numbered group with the same value.
        const index = t.pattern === "*" ? parse4Index(path, t.name) : null;
        if (index !== null) reads[String(index)] = { name: t.name, optional: true, slash: false };
        continue;
      }
      if (t.pattern !== null) return { why: `\`:${t.name}(${t.pattern})\` restricts the param with a regex` };
      const inner: Token5[] = [];
      if (t.prefix) inner.push({ type: "text", value: t.prefix });
      inner.push({ type: "param", name: t.name });
      if (t.optional) tokens.push({ type: "group", tokens: inner });
      else for (const piece of inner) piece.type === "text" ? text(piece.value) : tokens.push(piece);
    } else return { why: `\`${t.source}\` is regular-expression syntax` };
  }
  return { tokens, reads };
}

/** The numbered key Express 4 gives `:name(*)`'s inner `(.*)`, from its compiled keys. */
function parse4Index(path: string, name: string): number | null {
  const keys = pathRegExp(path).keys;
  const at = keys.findIndex((k) => k.name === name);
  const next = keys[at + 1];
  return next && typeof next.name === "number" ? next.name : null;
}

/** Express 4's regex for `path` as a RegExp literal, with named groups for its named params. */
export function regexpLiteral(path: string, options: PathRegExpOptions): string | null {
  const { source, flags, keys } = pathRegExp(path, options);
  let i = 0;
  let bad = false;
  const named = source.replace(/\\.|\((?:\?<(.*?)>)?(?!\?)/g, (m) => {
    if (m[0] === "\\") return m;
    const key = keys[i++];
    if (!key || typeof key.name === "number") return m;
    if (!/^[A-Za-z_$][\w$]*$/.test(key.name)) bad = true;
    return `(?<${key.name}>`;
  });
  if (bad) return null;
  // Escape `/` for a literal; `\/` stays as it is.
  return `/${named.replace(/\\.|\//g, (m) => (m === "/" ? "\\/" : m))}/${flags}`;
}

/**
 * The Express 5 form of an Express 4 path. `options` are how Express 4
 * compiled it: `{ end: false }` for `use()`, and the app's `strict routing` and
 * `case sensitive routing`.
 */
export function planPath(path: string, options: PathRegExpOptions = {}): PathPlan {
  const converted = toTokens(path);
  if ("tokens" in converted) {
    const next = formatPath(converted.tokens);
    if (next === path && !Object.keys(converted.reads).length) return { kind: "same" };
    parse5(next);
    return { kind: "string", path: next, reads: converted.reads };
  }
  const literal = regexpLiteral(path, options);
  if (!literal) return { kind: "regexp", literal: "", why: converted.why };
  return { kind: "regexp", literal, why: converted.why };
}

/** The expression Express 4's value of a key is in Express 5: `req.params.splat?.join("/") ?? ""` (group it where an operator binds tighter than `??`). */
export function readExpression(params: string, read: ParamRead): string {
  const join = read.optional ? `${params}.${read.name}?.join("/") ?? ""` : `${params}.${read.name}.join("/")`;
  return read.slash ? `"/" + ${read.optional ? `(${join})` : join}` : join;
}

/** Whether a string path is the same in both: plain text and params (Express 5 would read it the same). */
export function unchanged(path: string): boolean {
  return planPath(path).kind === "same";
}
