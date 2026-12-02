// Cargo manifests and lockfiles, read as text: jssg parses no TOML, so this
// reads the small part of it that dependency declarations use.
import { semver } from "codemod/deps";
import { files } from "codemod/files";

/** One dependency as a Cargo.toml declares it. */
export interface CargoDependency {
  /** The manifest, relative to the target. */
  manifest: string;
  /** The table it is in: `dependencies`, `dev-dependencies`, `workspace.dependencies`, `target.'cfg(unix)'.dependencies`... */
  table: string;
  /** The key: the name the code uses (with `-` for `_`), unless `package` renames it. */
  key: string;
  /** The crate on crates.io: `package = "..."`, else the key. */
  crate: string;
  /** The version requirement as written (`"0.7"`, `"=0.7.5"`); null when it has none (path, git, workspace). */
  range: string | null;
  /** Where the requirement's text (inside its quotes) starts and ends in the manifest. */
  rangeStart: number | null;
  rangeEnd: number | null;
  /** `workspace = true`: the requirement is the workspace's. */
  workspace: boolean;
  features: string[];
  /** Where the dependency's declaration starts and ends (the line, or the whole `[dependencies.x]` table). */
  start: number;
  end: number;
}

/** A parsed TOML value, with where its text is. */
type Value =
  | { kind: "string"; value: string; start: number; end: number }
  | { kind: "table"; entries: Map<string, Value>; start: number; end: number }
  | { kind: "array"; items: Value[]; start: number; end: number }
  | { kind: "other"; text: string; start: number; end: number };

class Reader {
  pos = 0;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
  peek(): string {
    return this.text[this.pos] ?? "";
  }
  /** Skip spaces, and newlines and comments when `lines`. */
  skip(lines: boolean): void {
    for (;;) {
      const c = this.peek();
      if (c === " " || c === "\t" || (lines && (c === "\n" || c === "\r"))) this.pos++;
      else if (c === "#") while (this.pos < this.text.length && this.peek() !== "\n") this.pos++;
      else return;
    }
  }
  key(): string[] {
    const parts: string[] = [];
    for (;;) {
      this.skip(false);
      const c = this.peek();
      if (c === '"' || c === "'") {
        const s = this.string();
        parts.push(s.kind === "string" ? s.value : "");
      } else {
        const start = this.pos;
        while (/[A-Za-z0-9_-]/.test(this.peek())) this.pos++;
        parts.push(this.text.slice(start, this.pos));
      }
      this.skip(false);
      if (this.peek() !== ".") return parts;
      this.pos++;
    }
  }
  string(): Value {
    const start = this.pos;
    const quote = this.peek();
    const triple = this.text.startsWith(quote.repeat(3), this.pos);
    const close = triple ? quote.repeat(3) : quote;
    this.pos += close.length;
    let value = "";
    while (this.pos < this.text.length && !this.text.startsWith(close, this.pos)) {
      const c = this.text[this.pos++];
      if (c === "\\" && quote === '"') value += this.text[this.pos++] ?? "";
      else value += c;
    }
    this.pos += close.length;
    return { kind: "string", value, start: start + close.length, end: this.pos - close.length };
  }
  value(): Value {
    this.skip(false);
    const start = this.pos;
    const c = this.peek();
    if (c === '"' || c === "'") return this.string();
    if (c === "{") {
      this.pos++;
      const entries = new Map<string, Value>();
      for (;;) {
        this.skip(true);
        if (this.peek() === "}") {
          this.pos++;
          break;
        }
        const key = this.key();
        this.skip(false);
        if (this.peek() === "=") this.pos++;
        setPath(entries, key, this.value());
        this.skip(true);
        if (this.peek() === ",") this.pos++;
        else if (this.peek() !== "}") break;
      }
      return { kind: "table", entries, start, end: this.pos };
    }
    if (c === "[") {
      this.pos++;
      const items: Value[] = [];
      for (;;) {
        this.skip(true);
        if (this.peek() === "]" || this.pos >= this.text.length) {
          this.pos++;
          break;
        }
        items.push(this.value());
        this.skip(true);
        if (this.peek() === ",") this.pos++;
      }
      return { kind: "array", items, start, end: this.pos };
    }
    while (this.pos < this.text.length && !/[,}\]\n#]/.test(this.peek())) this.pos++;
    return { kind: "other", text: this.text.slice(start, this.pos).trim(), start, end: this.pos };
  }
}

function setPath(entries: Map<string, Value>, key: string[], value: Value): void {
  let table = entries;
  for (const part of key.slice(0, -1)) {
    let next = table.get(part);
    if (!next || next.kind !== "table") {
      next = { kind: "table", entries: new Map(), start: value.start, end: value.end };
      table.set(part, next);
    }
    next.end = Math.max(next.end, value.end);
    table = next.entries;
  }
  table.set(key.at(-1)!, value);
}

/** A TOML document's tables: `[a.b]` headers and their keys (dotted keys nested), each with where it is. */
export interface TomlTable {
  name: string[];
  /** Array-of-tables header (`[[package]]`). */
  array: boolean;
  entries: Map<string, Value>;
  start: number;
  end: number;
}

export function parseToml(text: string): TomlTable[] {
  const r = new Reader(text);
  const tables: TomlTable[] = [{ name: [], array: false, entries: new Map(), start: 0, end: 0 }];
  for (;;) {
    r.skip(true);
    if (r.pos >= text.length) break;
    const start = r.pos;
    if (r.peek() === "[") {
      const array = text.startsWith("[[", r.pos);
      r.pos += array ? 2 : 1;
      const name = r.key();
      r.skip(false);
      r.pos += array ? 2 : 1;
      tables.at(-1)!.end = start;
      tables.push({ name, array, entries: new Map(), start, end: text.length });
      continue;
    }
    const key = r.key();
    r.skip(false);
    if (r.peek() !== "=") {
      while (r.pos < text.length && r.peek() !== "\n") r.pos++;
      continue;
    }
    r.pos++;
    setPath(tables.at(-1)!.entries, key, r.value());
  }
  tables.at(-1)!.end = text.length;
  return tables;
}

const DEPENDENCY_TABLE = /^(?:dependencies|dev-dependencies|build-dependencies|workspace\.dependencies|target\.[^]*\.(?:dependencies|dev-dependencies|build-dependencies))$/;

function dependencyOf(manifest: string, table: string, key: string, value: Value, start: number, end: number): CargoDependency {
  const entries = value.kind === "table" ? value.entries : new Map<string, Value>();
  const version = value.kind === "string" ? value : entries.get("version");
  const pkg = entries.get("package");
  const workspace = entries.get("workspace");
  const features = entries.get("features");
  return {
    manifest,
    table,
    key,
    crate: pkg?.kind === "string" ? pkg.value : key,
    range: version?.kind === "string" ? version.value : null,
    rangeStart: version?.kind === "string" ? version.start : null,
    rangeEnd: version?.kind === "string" ? version.end : null,
    workspace: workspace?.kind === "other" && workspace.text === "true",
    features: features?.kind === "array" ? features.items.flatMap((i) => (i.kind === "string" ? [i.value] : [])) : [],
    start,
    end,
  };
}

/** Every dependency a Cargo.toml declares, in every dependency table. */
export function cargoDependencies(manifest: string): CargoDependency[] {
  const text = files.read(manifest);
  const found: CargoDependency[] = [];
  for (const table of parseToml(text)) {
    const name = table.name.join(".");
    if (DEPENDENCY_TABLE.test(name)) {
      for (const [key, value] of table.entries) found.push(dependencyOf(manifest, name, key, value, value.start, value.end));
      continue;
    }
    // `[dependencies.axum]`
    const parent = table.name.slice(0, -1).join(".");
    if (table.name.length > 1 && DEPENDENCY_TABLE.test(parent)) {
      const value: Value = { kind: "table", entries: table.entries, start: table.start, end: table.end };
      found.push(dependencyOf(manifest, parent, table.name.at(-1)!, value, table.start, table.end));
    }
  }
  return found;
}

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

function join(dir: string, name: string): string {
  return dir ? `${dir}/${name}` : name;
}

/** The Cargo.toml of the crate a file belongs to: the nearest one at or above it with a `[package]`. */
export function manifestOf(file: string): string | null {
  for (let dir = dirOf(file); ; dir = dirOf(dir)) {
    const manifest = join(dir, "Cargo.toml");
    if (files.exists(manifest) && /^\s*\[package\]/m.test(files.read(manifest))) return manifest;
    if (!dir) return null;
  }
}

/** The workspace root manifest above (or at) a crate's manifest: the nearest with `[workspace]`. */
export function workspaceManifestOf(manifest: string): string | null {
  for (let dir = dirOf(manifest); ; dir = dirOf(dir)) {
    const candidate = join(dir, "Cargo.toml");
    if (files.exists(candidate) && /^\s*\[workspace\]/m.test(files.read(candidate))) return candidate;
    if (!dir) return null;
  }
}

/** Versions of `crate` a Cargo.lock at the workspace root (or the crate's directory) installs. */
export function lockedVersions(manifest: string, crate: string): string[] {
  const root = workspaceManifestOf(manifest) ?? manifest;
  for (const dir of [dirOf(root), dirOf(manifest)]) {
    const lock = join(dir, "Cargo.lock");
    if (!files.exists(lock)) continue;
    const versions: string[] = [];
    for (const table of parseToml(files.read(lock))) {
      if (!table.array || table.name.join(".") !== "package") continue;
      const name = table.entries.get("name");
      const version = table.entries.get("version");
      if (name?.kind === "string" && name.value === crate && version?.kind === "string") versions.push(version.value);
    }
    return versions;
  }
  return [];
}

/** How a crate declares `crate`, with the requirement a `workspace = true` declaration inherits. */
export interface ResolvedDependency extends CargoDependency {
  /** The workspace's declaration, when this one says `workspace = true`. */
  inherited: CargoDependency | null;
  /** The requirement in effect: this declaration's, or the workspace's. */
  requirement: string | null;
  /** The version Cargo.lock installs for it (the newest the requirement accepts); null without a lockfile entry. */
  installed: string | null;
}

/** The crate's declaration of `crate` (a runtime one before dev and build ones), or null. */
export function dependencyOn(manifest: string, crate: string): ResolvedDependency | null {
  const all = cargoDependencies(manifest).filter((d) => d.crate === crate && d.table !== "workspace.dependencies");
  const order = (d: CargoDependency) => (d.table.endsWith("dev-dependencies") ? 2 : d.table.endsWith("build-dependencies") ? 1 : 0);
  const dep = all.sort((a, b) => order(a) - order(b))[0];
  if (!dep) return null;
  let inherited: CargoDependency | null = null;
  if (dep.workspace) {
    const root = workspaceManifestOf(manifest);
    inherited = root ? (cargoDependencies(root).find((d) => d.table === "workspace.dependencies" && d.key === dep.key) ?? null) : null;
  }
  const requirement = inherited?.range ?? dep.range;
  const versions = lockedVersions(manifest, crate).filter((v) => !requirement || semver.satisfies(v, requirement, { ecosystem: "cargo" }) !== false);
  const installed = versions.sort((a, b) => semver.compare(b, a, { ecosystem: "cargo" }))[0] ?? null;
  return { ...dep, inherited, requirement, installed };
}

/**
 * The names a crate's code reaches `crate` by: its Cargo key with `-` as
 * `_`, or the key a `package = "..."` rename gives it.
 */
export function crateNames(manifest: string | null, crate: string): string[] {
  const names = new Set([crate.replaceAll("-", "_")]);
  if (manifest) for (const d of cargoDependencies(manifest)) if (d.crate === crate) names.add(d.key.replaceAll("-", "_"));
  return [...names];
}

/** `0.7` for 0.7.x, `1` for 1.x: the part of a version Cargo treats as its major. */
export function cargoMajor(version: string): string | null {
  const m = /^(\d+)\.(\d+)/.exec(version);
  if (!m) return null;
  return m[1] === "0" ? `0.${m[2]}` : m[1];
}
