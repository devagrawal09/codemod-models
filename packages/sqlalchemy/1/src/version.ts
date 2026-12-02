// Which SQLAlchemy version a file is written for, from the Python manifests
// and lockfiles nearest to it.
import { files } from "codemod/files";
import type { SgNode } from "codemod/ast-grep";
import { fileOf } from "./syntax.ts";

const MAJOR = 1;

export interface Declaration {
  /** The file that declares it, relative to the target. */
  file: string;
  /** The requirement as written: `>=1.4,<2`, `^1.4.29`, `==1.4.54`. */
  range: string;
  /** The version a lockfile next to it installs, or null. */
  installed: string | null;
  /** The version the code is taken to be written for: the installed one, else the lowest the range accepts. */
  version: string | null;
}

const NAME = /^\s*["']?sqlalchemy(\[[^\]]*\])?["']?\s*/i;

/** The lowest version a requirement accepts (`>=1.4.3,<2` → 1.4.3, `^1.4` → 1.4, `<2` → 1.0), or null. */
export function minVersion(range: string): string | null {
  const clauses = range.split(/[,|]/).map((c) => c.trim()).filter(Boolean);
  for (const clause of clauses) {
    const m = /^(===|==|>=|~=|\^|~|>)?\s*v?(\d+(?:\.\d+)*)/.exec(clause);
    if (m && m[1] !== "<" && !clause.startsWith("<") && !clause.startsWith("!=")) return m[2]!;
  }
  for (const clause of clauses) {
    const m = /^<=?\s*(\d+)(?:\.(\d+))?/.exec(clause);
    if (m) return m[2] && m[2] !== "0" ? `${m[1]}.0` : `${Number(m[1]) - 1}.0`;
  }
  return null;
}

/** Whether a requirement lets in some version of `major` (`>=1.4` does 2, `^1.4` and `<2` don't). */
export function acceptsMajor(range: string, major: number): boolean {
  const min = minVersion(range);
  if (min && Number(min.split(".")[0]) > major) return false;
  for (const clause of range.split(/[,|]/).map((c) => c.trim())) {
    const pin = /^(==|===|\^|~=|~)\s*v?(\d+)(\.\d+)?/.exec(clause);
    // ~=1.4 and ^1.4 stay in 1; ~=1 (one part) is >=1.
    if (pin && !(pin[1] === "~=" && !pin[3]) && Number(pin[2]) !== major) return false;
    const upper = /^<(=?)\s*(\d+)(?:\.(\d+))?/.exec(clause);
    if (upper) {
      const [, eq, maj, minor] = upper;
      if (major > Number(maj) || (major === Number(maj) && !eq && !(minor && minor !== "0"))) return false;
    }
  }
  return true;
}

function parentDirs(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  const dirs: string[] = [];
  for (let i = parts.length; i >= 0; i--) dirs.push(parts.slice(0, i).join("/"));
  return dirs;
}

const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

function read(path: string): string | null {
  try {
    return files.exists(path) ? files.read(path) : null;
  } catch {
    return null;
  }
}

/** SQLAlchemy's requirement in one manifest's text, or null. */
function requirementIn(name: string, text: string): string | null {
  if (name.endsWith(".toml")) {
    // [tool.poetry.dependencies] SQLAlchemy = "^1.4" or { version = "^1.4", extras = [...] }
    const poetry = /^\s*sqlalchemy\s*=\s*(?:"([^"]*)"|\{[^}]*version\s*=\s*"([^"]*)")/im.exec(text);
    if (poetry) return poetry[1] ?? poetry[2] ?? null;
    // PEP 621 lists: "SQLAlchemy[asyncio]>=1.4,<2"
    const pep = /["']\s*sqlalchemy(?:\[[^\]]*\])?\s*([^"';]*)/i.exec(text);
    return pep ? pep[1]!.trim() || "*" : null;
  }
  if (name === "setup.py" || name === "setup.cfg") {
    const m = /["']?\s*sqlalchemy(?:\[[^\]]*\])?\s*([<>=!~^][^"'\n;]*)?["']?/i.exec(text);
    return m ? (m[1] ?? "*").trim() : null;
  }
  // requirements*.txt
  for (const line of text.split("\n")) {
    const clean = line.replace(/#.*/, "");
    if (NAME.test(clean)) return clean.replace(NAME, "").replace(/;.*/, "").trim() || "*";
  }
  return null;
}

/** The version a lockfile installs, or null. */
function installedIn(name: string, text: string): string | null {
  if (name === "Pipfile.lock") {
    const m = /"sqlalchemy"\s*:\s*\{[^}]*"version"\s*:\s*"==([^"]+)"/i.exec(text);
    return m?.[1] ?? null;
  }
  // uv.lock and poetry.lock: [[package]] name = "sqlalchemy" version = "1.4.54"
  const m = /name\s*=\s*"sqlalchemy"\s*\n\s*version\s*=\s*"([^"]+)"/i.exec(text);
  return m?.[1] ?? null;
}

const MANIFESTS = ["pyproject.toml", "setup.cfg", "setup.py", "Pipfile"];
const LOCKS = ["uv.lock", "poetry.lock", "Pipfile.lock"];

/** The nearest declaration of SQLAlchemy above a file, or null. */
export function declarationFor(file: string): Declaration | null {
  for (const dir of parentDirs(file)) {
    let found: { file: string; range: string } | null = null;
    for (const name of MANIFESTS) {
      const text = read(join(dir, name));
      const range = text === null ? null : requirementIn(name, text);
      if (range !== null) { found = { file: join(dir, name), range }; break; }
    }
    if (!found) {
      const candidates = [...files.list(join(dir, "requirements*.txt")), ...files.list(join(dir, "requirements/*.txt"))];
      for (const path of candidates) {
        const range = requirementIn("requirements.txt", read(path) ?? "");
        if (range !== null) { found = { file: path, range }; break; }
      }
    }
    if (!found) continue;
    let installed: string | null = null;
    for (const name of LOCKS) {
      const text = read(join(dir, name));
      if (text) { installed = installedIn(name, text); if (installed) break; }
    }
    const min = minVersion(found.range);
    // A requirement bumped past the lockfile (not locked yet) is the intent.
    const version = installed && acceptsMajor(found.range, Number(installed.split(".")[0])) ? installed : min;
    return { ...found, installed, version };
  }
  return null;
}

const checked = new Map<string, boolean>();

/**
 * Throws unless `node`'s file is written for SQLAlchemy 1.x: the version a
 * lockfile installs next to the nearest manifest that declares it, else the
 * lowest version its requirement accepts. Checked once per file.
 */
export function checkMajor(node: SgNode): void {
  const file = fileOf(node);
  if (checked.get(file)) return;
  const relative = file.replace(/^\/+/, "");
  const target = relativeToTarget(relative);
  const declaration = declarationFor(target);
  const skip = "pass sqlalchemy({ checkVersion: false }) to read it anyway";
  if (!declaration) throw new Error(`${target}: no pyproject.toml, setup.py, setup.cfg, Pipfile or requirements file declares SQLAlchemy, so its version is unknown; ${skip}`);
  if (declaration.version === null || Number(declaration.version.split(".")[0]) !== MAJOR) {
    throw new Error(`${target}: this model reads SQLAlchemy 1.x, but ${declaration.file} declares SQLAlchemy ${declaration.range}; ${skip}`);
  }
  checked.set(file, true);
}

/** A step's file name, relative to the target (file names may come absolute). */
function relativeToTarget(path: string): string {
  if (files.exists(path)) return path;
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) {
    const rest = parts.slice(i).join("/");
    if (files.exists(rest)) return rest;
  }
  return path;
}
