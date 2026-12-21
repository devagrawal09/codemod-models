/**
 * A .gitignore glob matcher with no module state. It matches as minimatch 11 does with
 * `{ dot: true, nonegate: true, nocomment: true, nobrace: true, noext: true, platform: "linux" }`,
 * which this model used before (tests/gitignore-glob.test.ts compares them). `codemod publish`
 * bundles a workflow and its npm imports into one file, and the engine then refuses a step
 * callback that reaches a module-level binding that is reassigned, as minimatch's caches are.
 */

/** POSIX classes as Unicode properties; graph and print are built by negation. */
const POSIX_CLASSES: [string, string, boolean][] = [
  ["[:alnum:]", "\\p{L}\\p{Nl}\\p{Nd}", false],
  ["[:alpha:]", "\\p{L}\\p{Nl}", false],
  ["[:ascii:]", "\\x00-\\x7f", false],
  ["[:blank:]", "\\p{Zs}\\t", false],
  ["[:cntrl:]", "\\p{Cc}", false],
  ["[:digit:]", "\\p{Nd}", false],
  ["[:graph:]", "\\p{Z}\\p{C}", true],
  ["[:lower:]", "\\p{Ll}", false],
  ["[:print:]", "\\p{C}", true],
  ["[:punct:]", "\\p{P}\\p{S}", false],
  ["[:space:]", "\\p{Z}\\t\\r\\n\\v\\f", false],
  ["[:upper:]", "\\p{Lu}", false],
  ["[:word:]", "\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}", false],
  ["[:xdigit:]", "A-Fa-f0-9", false],
];
/** A class that matches nothing; it makes its whole portion match nothing. */
const NO_MATCH = "$.";

const escapeRegExp = (text: string) => text.replace(/[\^$\\.*+?()[\]{}|/]/g, "\\$&");
const escapeClassChar = (char: string) => char.replace(/[[\]\\^-]/g, "\\$&");

/**
 * Parse the class that opens at `start` (a `[`): its RegExp source and where it ends. `end` is
 * `start` when the class doesn't close (the `[` is then literal), and the glob's length when the
 * class can't match anything (no members left, or a range that ends in a POSIX class).
 */
function parseClass(glob: string, start: number): { source: string; end: number } {
  const ranges: string[] = [];
  const negs: string[] = [];
  let i = start + 1;
  let sawStart = false;
  let escaping = false;
  let negate = false;
  let end = start;
  let rangeStart = "";
  scan: while (i < glob.length) {
    const c = String.fromCodePoint(glob.codePointAt(i)!);
    if ((c === "!" || c === "^") && i === start + 1) { negate = true; i++; continue; }
    if (c === "]" && sawStart && !escaping) { end = i + 1; break; }
    sawStart = true;
    if (c === "\\" && !escaping) { escaping = true; i++; continue; }
    if (c === "[" && !escaping) {
      for (const [name, property, negated] of POSIX_CLASSES) {
        if (!glob.startsWith(name, i)) continue;
        if (rangeStart) return { source: NO_MATCH, end: glob.length };
        i += name.length;
        (negated ? negs : ranges).push(property);
        continue scan;
      }
    }
    escaping = false;
    if (rangeStart) {
      if (c.codePointAt(0)! > rangeStart.codePointAt(0)!) ranges.push(`${escapeClassChar(rangeStart)}-${escapeClassChar(c)}`);
      else if (c === rangeStart) ranges.push(escapeClassChar(c));
      rangeStart = "";
      i += c.length;
      continue;
    }
    if (glob.startsWith("-]", i + c.length)) { ranges.push(escapeClassChar(c + "-")); i += c.length + 1; continue; }
    if (glob.startsWith("-", i + c.length)) { rangeStart = c; i += c.length + 1; continue; }
    ranges.push(escapeClassChar(c));
    i += c.length;
  }
  if (end < i) return { source: "", end: start };
  if (!ranges.length && !negs.length) return { source: NO_MATCH, end: glob.length };
  const included = `[${negate ? "^" : ""}${ranges.join("")}]`;
  const excluded = `[${negate ? "" : "^"}${negs.join("")}]`;
  const source = ranges.length && negs.length ? `(?:${included}|${excluded})` : ranges.length ? included : excluded;
  return { source, end };
}

/** One path portion: a literal compared as text, or a RegExp, which never matches `.` or `..`. */
function portion(glob: string): string | RegExp {
  let source = "";
  let literal = "";
  let magic = false;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "\\" && i < glob.length - 1) {
      literal += glob[++i];
      source += escapeRegExp(glob[i]);
    } else if (c === "*") {
      magic = true;
      while (glob[i + 1] === "*") i++;
      source += "[^/]*?";
    } else if (c === "?") {
      magic = true;
      source += "[^/]";
    } else if (c === "[") {
      const parsed = parseClass(glob, i);
      if (parsed.end !== i) {
        magic = true;
        source += parsed.source;
        i = parsed.end - 1;
      } else {
        literal += c;
        source += escapeRegExp(c);
      }
    } else {
      literal += c;
      source += escapeRegExp(c);
    }
  }
  if (!magic) return literal;
  return new RegExp(`^(?!\\.\\.?$)${source}$`, "u");
}

const GLOBSTAR = Symbol("**");

/** Resolve `..` after a named portion and collapse adjacent `**`, as minimatch's default optimization does. */
function optimize(parts: string[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (part === "**" && prev === "**") continue;
    if (part === ".." && out.length > 0 && prev && prev !== ".." && prev !== "." && prev !== "**") { out.pop(); continue; }
    out.push(part);
  }
  return out.length ? out : [""];
}

/**
 * Whether `path` (portions separated by `/`) matches `glob`, as described above. A trailing `**`
 * matches one or more portions, so `b/**` doesn't match `b`; no `**` matches `.` or `..`.
 */
export function gitignoreGlob(glob: string): (path: string) => boolean {
  if (!glob) return path => path === "";
  const pattern = optimize(glob.split(/\/+/)).map(part => part === "**" ? GLOBSTAR : part === "" ? "" : portion(part));
  const matchPortion = (p: string | RegExp, f: string) => typeof p === "string" ? p === f : p.test(f);
  const matchFrom = (file: string[], fi: number, pi: number): boolean => {
    for (; fi < file.length && pi < pattern.length; fi++, pi++) {
      const p = pattern[pi];
      if (p === GLOBSTAR) {
        if (pi === pattern.length - 1) {
          for (; fi < file.length; fi++) if (file[fi] === "." || file[fi] === "..") return false;
          return true;
        }
        for (let skip = fi; skip <= file.length; skip++) {
          if (matchFrom(file, skip, pi + 1)) return true;
          if (skip < file.length && (file[skip] === "." || file[skip] === "..")) return false;
        }
        return false;
      }
      if (!matchPortion(p, file[fi])) return false;
    }
    if (fi === file.length && pi === pattern.length) return true;
    if (fi === file.length) return false;
    return fi === file.length - 1 && file[fi] === "";
  };
  return path => matchFrom(path.split(/\/+/), 0, 0);
}
