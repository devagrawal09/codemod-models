import { files } from "codemod/files";

/** What a module specifier names. */
export type SpecifierKind = "relative" | "absolute" | "builtin" | "package" | "url" | "imports";

/** Node's built-in modules (without `node:`), as of Node 24. */
export const BUILTINS = new Set([
  "assert", "assert/strict", "async_hooks", "buffer", "child_process", "cluster", "console", "constants", "crypto", "dgram",
  "diagnostics_channel", "dns", "dns/promises", "domain", "events", "fs", "fs/promises", "http", "http2", "https", "inspector",
  "inspector/promises", "module", "net", "os", "path", "path/posix", "path/win32", "perf_hooks", "process", "punycode",
  "querystring", "readline", "readline/promises", "repl", "stream", "stream/consumers", "stream/promises", "stream/web",
  "string_decoder", "sys", "timers", "timers/promises", "tls", "trace_events", "tty", "url", "util", "util/types", "v8", "vm",
  "wasi", "worker_threads", "zlib",
]);

export function specifierKind(specifier: string): SpecifierKind {
  if (/^\.\.?(?:\/|$)/.test(specifier)) return "relative";
  if (specifier.startsWith("/")) return "absolute";
  if (specifier.startsWith("#")) return "imports";
  if (specifier.startsWith("node:") || BUILTINS.has(specifier)) return "builtin";
  if (/^[a-z][a-z0-9+.-]*:/i.test(specifier)) return "url";
  return "package";
}

/** Whether a relative specifier ends in a file extension (`./a.js`, `../b.json`), not a bare name or a directory. */
export function hasExtension(specifier: string): boolean {
  const last = specifier.split("/").pop() ?? "";
  return last !== "." && last !== ".." && /\.[A-Za-z0-9]+$/.test(last);
}

/** How a relative specifier reached its file. */
export type ResolvedVia = "exact" | "extension" | "directory-main" | "directory-index";

export interface Resolved {
  /** The file, relative to the target. */
  path: string;
  via: ResolvedVia;
}

/** `path` joined onto `base` (both relative to the target), or undefined when it climbs out of the target. */
export function joinPath(base: string, path: string): string | undefined {
  const segments = base.split("/").filter(Boolean);
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!segments.length) return undefined;
      segments.pop();
    } else segments.push(part);
  }
  return segments.join("/");
}

export function dirOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

function isFile(path: string): boolean {
  if (!path) return false;
  try {
    files.read(path);
    return true;
  } catch {
    return false;
  }
}

/** The extensions `require()` tries, in order. */
export const REQUIRE_EXTENSIONS = [".js", ".json", ".node"];

/**
 * Where `require(specifier)` from `from` loads, by Node's CommonJS algorithm: the exact file, then `.js`,
 * `.json`, `.node`, then a directory's package.json `main` and its `index.*`. Relative specifiers only;
 * undefined when nothing in the target matches.
 */
export function resolveRequire(from: string, specifier: string): Resolved | undefined {
  if (specifierKind(specifier) !== "relative") return undefined;
  const path = joinPath(dirOf(from), specifier);
  if (path === undefined) return undefined;
  const file = (name: string): Resolved | undefined => {
    if (isFile(name)) return { path: name, via: "exact" };
    for (const ext of REQUIRE_EXTENSIONS) if (isFile(name + ext)) return { path: name + ext, via: "extension" };
    return undefined;
  };
  const index = (name: string): Resolved | undefined => {
    const base = name ? name + "/" : "";
    for (const ext of REQUIRE_EXTENSIONS) if (isFile(base + "index" + ext)) return { path: base + "index" + ext, via: "directory-index" };
    return undefined;
  };
  /** A trailing slash or a `.`/`..` last segment forces a directory load. */
  if (!/(?:\/|(?:^|\/)\.\.?)$/.test(specifier)) {
    const direct = file(path);
    if (direct) return direct;
  }
  let manifest: string | undefined;
  try {
    manifest = files.read(path ? path + "/package.json" : "package.json");
  } catch {
    manifest = undefined;
  }
  if (manifest !== undefined) {
    let main: unknown;
    try {
      main = (JSON.parse(manifest) as { main?: unknown }).main;
    } catch {
      return undefined;
    }
    if (typeof main === "string" && main && !main.startsWith("/")) {
      const entry = joinPath(path, main);
      if (entry !== undefined) {
        const resolved = file(entry) ?? index(entry);
        if (resolved) return { path: resolved.path, via: "directory-main" };
      }
    }
  }
  return index(path);
}

/** Where `import` of a relative specifier loads in ESM: the exact file only (ESM resolves no extensions or directories). */
export function resolveImport(from: string, specifier: string): Resolved | undefined {
  if (specifierKind(specifier) !== "relative") return undefined;
  const path = joinPath(dirOf(from), specifier.replace(/[?#].*$/, ""));
  return path !== undefined && isFile(path) ? { path, via: "exact" } : undefined;
}

/** The relative specifier from `from` to the file `to` (`./a.js`, `../lib/index.js`). */
export function relativeSpecifier(from: string, to: string): string {
  const a = dirOf(from).split("/").filter(Boolean);
  const b = to.split("/").filter(Boolean);
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  const up = a.length - i;
  const rest = b.slice(i).join("/");
  return up ? "../".repeat(up) + rest : "./" + rest;
}

/**
 * The specifier an `import` in `from` needs to load what `require(specifier)` loads today: the same text when
 * it names the file exactly, else the file with its extension (`./lib` to `./lib/index.js`). Null when it doesn't
 * resolve, or isn't relative.
 */
export function esmSpecifier(from: string, specifier: string): string | null {
  const resolved = resolveRequire(from, specifier);
  if (!resolved) return null;
  if (resolved.via === "exact") return specifier;
  return relativeSpecifier(from, resolved.path);
}
