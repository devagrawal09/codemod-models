// Where a Python project declares pydantic, and which major that means.
// `codemod/deps` reads Python lockfiles (uv.lock, poetry.lock, Pipfile.lock)
// but no Python manifests, so the manifests are read here as text.

import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

export interface Requirement {
  /** The manifest, relative to the target. */
  file: string;
  /** 1-based line of the declaration. */
  line: number;
  /** The declaration as written: `pydantic[email]>=1.8,<2.0`, `pydantic = "^1.10"`. */
  text: string;
  /** The version specifier alone: `>=1.8,<2.0`, `^1.10`, `==1.10.21`, or "" when unconstrained. */
  specifier: string;
  /** The extras: `["email", "dotenv"]`. */
  extras: string[];
  /** The exact version it pins, or null. */
  pinned: string | null;
  /** The major it means: the pin's, the lower bound's, or one below an exclusive upper bound; null when unconstrained. */
  major: number | null;
}

/** Manifest file names read in each directory, in the order they are listed. */
const MANIFESTS = ["pyproject.toml", "setup.py", "setup.cfg", "Pipfile"];

/** Every declaration of `name` in the manifests of `dir` (relative to the target, "." for the root). */
export function requirementsIn(dir: string, name: string): Requirement[] {
  const prefix = dir === "." || dir === "" ? "" : `${dir}/`;
  const paths = [
    ...MANIFESTS.map((m) => `${prefix}${m}`).filter((p) => files.exists(p)),
    ...files.list(`${prefix}requirements*.txt`),
    ...files.list(`${prefix}requirements*.in`),
    ...files.list(`${prefix}requirements/*.txt`),
    ...files.list(`${prefix}requirements/*.in`),
  ];
  return [...new Set(paths)].flatMap((path) => requirementsOf(path, name));
}

/** Every manifest under the target that declares `name`, nearest the root first. */
export function allRequirements(name: string): Requirement[] {
  const paths = new Set<string>();
  for (const glob of [
    "**/pyproject.toml", "**/setup.py", "**/setup.cfg", "**/Pipfile",
    "**/requirements*.txt", "**/requirements*.in", "**/requirements/*.txt", "**/requirements/*.in",
  ]) {
    for (const path of files.list(glob)) if (!/(^|\/)(node_modules|\.venv|venv|site-packages)\//.test(path)) paths.add(path);
  }
  return [...paths]
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    .flatMap((path) => requirementsOf(path, name));
}

/** Declarations of `name` in one manifest. */
export function requirementsOf(path: string, name: string): Requirement[] {
  let text: string;
  try {
    text = files.read(path);
  } catch {
    return [];
  }
  const base = path.split("/").pop() ?? path;
  const lines = text.split("\n");
  const out: Requirement[] = [];
  const pattern = namePattern(name);
  lines.forEach((raw, index) => {
    const found = (decl: string, specifier: string, extras: string) =>
      out.push(make(path, index + 1, decl.trim(), specifier.trim(), extras));
    if (base.endsWith(".txt") || base.endsWith(".in") || base === "setup.cfg") {
      const line = raw.replace(/\s+#.*$/, "");
      const m = new RegExp(`^\\s*(${pattern})(\\[[^\\]]*\\])?\\s*([<>=!~^][^;#]*)?(;.*)?$`, "i").exec(line);
      if (m) found(line, m[3] ?? "", m[2] ?? "");
      return;
    }
    // PEP 508 strings: pyproject's [project] arrays, dependency groups, setup.py.
    const quoted = new RegExp(`(["'])(${pattern})(\\[[^\\]]*\\])?\\s*([<>=!~][^"';]*)?\\s*(;[^"']*)?\\1`, "i");
    const q = quoted.exec(raw);
    if (q) {
      found(q[0].slice(1, -1), q[4] ?? "", q[3] ?? "");
      return;
    }
    // Poetry and Pipfile tables: `pydantic = "^1.10"`, `pydantic = { version = "^1.10", extras = [...] }`.
    if (base === "pyproject.toml" || base === "Pipfile") {
      const table = new RegExp(`^\\s*["']?(${pattern})["']?\\s*=\\s*(?:(["'])([^"']*)\\2|\\{(.*)\\})`, "i").exec(raw);
      if (table) {
        const inline = table[4] ?? "";
        const version = table[3] ?? /version\s*=\s*["']([^"']*)["']/.exec(inline)?.[1] ?? "";
        const extras = /extras\s*=\s*\[([^\]]*)\]/.exec(inline)?.[1] ?? "";
        found(raw, version === "*" ? "" : version, extras ? `[${extras.replace(/["'\s]/g, "")}]` : "");
      }
    }
  });
  return out;
}

function namePattern(name: string): string {
  // PEP 503: runs of -, _ and . are the same.
  return name.split(/[-_.]+/).map((part) => part.replace(/[^a-z0-9]/gi, "")).join("[-_.]+");
}

function make(file: string, line: number, text: string, specifier: string, extras: string): Requirement {
  const clauses = specifier.split(",").map((c) => c.trim()).filter(Boolean);
  let pinned: string | null = null;
  let lower: string | null = null;
  let upper: { version: string; inclusive: boolean } | null = null;
  for (const clause of clauses) {
    const m = /^(===|==|~=|>=|<=|!=|>|<|\^|~)?\s*v?([0-9][0-9a-z.*+-]*)$/i.exec(clause);
    if (!m) continue;
    const [, op = "", version] = m;
    if ((op === "==" || op === "===" || op === "") && !version.includes("*")) pinned = version;
    else if (op === "==" && version.includes("*")) lower = version.replace(/\.?\*.*$/, "") || null;
    else if (op === ">=" || op === ">" || op === "~=" || op === "^" || op === "~") lower = version;
    else if (op === "<" || op === "<=") upper = { version, inclusive: op === "<=" };
  }
  let major: number | null = null;
  if (pinned) major = majorOf(pinned);
  else if (lower) major = majorOf(lower);
  else if (upper) {
    const [maj, ...rest] = upper.version.split(".").map((p) => Number.parseInt(p, 10));
    const exactMajor = rest.every((p) => !p);
    major = upper.inclusive || !exactMajor ? maj : maj - 1;
  }
  return {
    file,
    line,
    text,
    specifier,
    extras: extras.replace(/^\[|\]$/g, "").split(",").map((e) => e.trim()).filter(Boolean),
    pinned,
    major,
  };
}

function majorOf(version: string): number | null {
  const n = Number.parseInt(version.split(".")[0] ?? "", 10);
  return Number.isNaN(n) ? null : n;
}

/**
 * The pydantic major for a file: what a lockfile at the root installs when
 * it installs one version, else the nearest directory at or above the file
 * whose manifests declare pydantic (a pin before a lower bound before an
 * upper bound). Null when nothing declares it. `cache` keeps each
 * directory's answer.
 */
export function pydanticMajorOf(path: string, cache: Map<string, Found | null>): Found | null {
  const parts = path.split("/").slice(0, -1);
  for (let i = parts.length; i >= 0; i--) {
    const dir = i === 0 ? "." : parts.slice(0, i).join("/");
    if (cache.has(dir)) {
      const hit = cache.get(dir);
      if (hit) return hit;
      continue;
    }
    const declared = requirementsIn(dir, "pydantic");
    if (!declared.length) {
      cache.set(dir, null);
      continue;
    }
    const found = decide(declared);
    cache.set(dir, found);
    return found;
  }
  return null;
}

export interface Found {
  major: number | null;
  /** Where the answer came from: a lockfile or the manifest declarations. */
  source: string;
  /** What was declared, for error messages. */
  declared: string;
}

function decide(declared: Requirement[]): Found {
  const label = declared.map((r) => `${r.file}:${r.line} ${r.text}`).join("; ");
  let installed: string[] = [];
  try {
    installed = dependencies().installed("pydantic");
  } catch {
    installed = [];
  }
  const fromLock = installed.length === 1 ? majorOf(installed[0]) : null;
  if (fromLock !== null) return { major: fromLock, source: `lockfile (${installed[0]})`, declared: label };
  const pinned = declared.find((r) => r.pinned);
  const bounded = declared.find((r) => r.major !== null);
  const pick = pinned ?? bounded ?? null;
  return { major: pick?.major ?? null, source: pick ? `${pick.file}:${pick.line}` : declared[0].file, declared: label };
}
