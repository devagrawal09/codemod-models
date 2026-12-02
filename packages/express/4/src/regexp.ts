// How Express 4 compiles a path string: path-to-regexp 0.1.12's pathToRegexp,
// ported unchanged in behaviour (MIT, (c) 2014 Blake Embrey).

/** A `req.params` key and where its capturing group opens in `source`. */
export interface PathKey {
  name: string | number;
  optional: boolean;
  /** Where the key's piece starts in `source` (for a named param, the `(?:` around its group). Keys are in the order of the capturing groups. */
  offset: number;
}

export interface PathRegExpOptions {
  /** Route paths end (`true`, the default); `use()` paths match a prefix (`false`). */
  end?: boolean;
  /** The app's `strict routing`: a trailing slash must match. Default false. */
  strict?: boolean;
  /** The app's `case sensitive routing`. Default false. */
  sensitive?: boolean;
}

const MATCHING_GROUP = /\\.|\((?:\?<(.*?)>)?(?!\?)/g;

/**
 * The regular expression Express 4 matches a path string with, and its keys:
 * what `req.params` gets, in group order. Routes use `{ end: true }`, `use()`
 * and mounts `{ end: false, strict: false }`.
 */
export function pathRegExp(path: string, options: PathRegExpOptions = {}): { source: string; flags: string; keys: PathKey[] } {
  const strict = !!options.strict;
  const end = options.end !== false;
  const flags = options.sensitive ? "" : "i";
  const keys: PathKey[] = [];
  let extraOffset = 0;
  let i = 0;
  let name = 0;
  let pos = 0;
  let backtrack = "";

  let out = path.replace(
    /\\.|(\/)?(\.)?:(\w+)(\(.*?\))?(\*)?(\?)?|[.*]|\/\(/g,
    (match: string, slash: string | undefined, format: string | undefined, key: string, capture: string | undefined, star: string | undefined, optional: string | undefined, offset: number) => {
      if (match[0] === "\\") {
        backtrack += match;
        pos += 2;
        return match;
      }
      if (match === ".") {
        backtrack += "\\.";
        extraOffset += 1;
        pos += 1;
        return "\\.";
      }
      if (slash || format) backtrack = "";
      else backtrack += path.slice(pos, offset);
      pos = offset + match.length;
      if (match === "*") {
        extraOffset += 3;
        return "(.*)";
      }
      if (match === "/(") {
        backtrack += "/";
        extraOffset += 2;
        return "/(?:";
      }
      const s = slash || "";
      const f = format ? "\\." : "";
      const o = optional || "";
      const c = capture
        ? capture.replace(/\\.|\*/, (m) => (m === "*" ? "(.*)" : m))
        : backtrack
          ? `((?:(?!/|${backtrack}).)+?)`
          : `([^/${f}]+?)`;
      keys.push({ name: key, optional: !!o, offset: offset + extraOffset });
      const result = `(?:${f}${s}${c}${star ? `((?:[/${f}].+?)?)` : ""})${o}`;
      extraOffset += result.length - match.length;
      return result;
    },
  );

  MATCHING_GROUP.lastIndex = 0;
  for (let m = MATCHING_GROUP.exec(out); m; m = MATCHING_GROUP.exec(out)) {
    if (m[0][0] === "\\") continue;
    if (i === keys.length || keys[i].offset > m.index) keys.splice(i, 0, { name: name++, optional: false, offset: m.index });
    i++;
  }

  out += strict ? "" : out[out.length - 1] === "/" ? "?" : "/?";
  if (end) out += "$";
  else if (out[out.length - 1] !== "/") out += "(?=/|$)";
  return { source: `^${out}`, flags, keys: keys.map((k) => ({ ...k, offset: k.offset + 1 })) };
}
