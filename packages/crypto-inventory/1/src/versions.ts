import type { LibrarySecurity } from "@codemod-models/security-facts-1";

/** Crate names compared with `-` and `_` the same: Cargo writes `aws-lc-rs`, a `use` writes `aws_lc_rs`. */
export const crateKey = (name: string): string => name.replaceAll("-", "_");

const pad = (version: string): { nums: number[]; pre: string } => {
  const [core, pre = ""] = version.split("-", 2);
  const nums = (core ?? "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  while (nums.length < 3) nums.push(0);
  return { nums: nums.slice(0, 3), pre };
};

/** Cargo version order: `1.0.0-rc.1` is before `1.0.0`. */
export function cmpCargo(a: string, b: string): number {
  const left = pad(a);
  const right = pad(b);
  for (let i = 0; i < 3; i++) if (left.nums[i] !== right.nums[i]) return left.nums[i]! - right.nums[i]!;
  if (left.pre === right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  return left.pre < right.pre ? -1 : 1;
}

const expand = (version: string): string => {
  const parts = version.split(".");
  while (parts.length < 3) parts.push("0");
  return parts.slice(0, 3).join(".");
};

/**
 * Whether a Cargo version meets a requirement (`>=0.14.11`, `<0.14.11`, `=0.14.11`, `0.14`, `^0.14.11`,
 * `~0.14.11`, comma-separated). A requirement this cannot read does not reject the version.
 */
export function cargoSatisfies(version: string, range: string): boolean {
  const parts = range.split(",").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return true;
  return parts.every((part) => {
    const match = /^(>=|<=|>|<|=|\^|~)?\s*(\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.]+)?)$/.exec(part);
    if (!match) return true;
    const op = match[1] || "^";
    const want = match[2]!;
    const full = expand(want);
    if (op === "=") return cmpCargo(version, full) === 0;
    if (op === ">=") return cmpCargo(version, full) >= 0;
    if (op === ">") return cmpCargo(version, full) > 0;
    if (op === "<=") return cmpCargo(version, full) <= 0;
    if (op === "<") return cmpCargo(version, full) < 0;
    const [major, minor] = full.split(".").map((part) => Number(part));
    if (op === "~") return cmpCargo(version, full) >= 0 && cmpCargo(version, `${major}.${(minor ?? 0) + 1}.0`) < 0;
    const upper = major === 0 ? `0.${(minor ?? 0) + 1}.0` : `${(major ?? 0) + 1}.0.0`;
    return cmpCargo(version, full) >= 0 && cmpCargo(version, upper) < 0;
  });
}

/** The lowest version a requirement names, for a manifest with no lockfile (npm's "first version of the range"). */
export function cargoLower(range: string): string | null {
  const match = /^(?:>=|>|=|\^|~)?\s*(\d+(?:\.\d+){0,2})/.exec(range.trim().split(",")[0]?.trim() ?? "");
  return match ? expand(match[1]!) : null;
}

/** Versions a Cargo.lock installs, keyed by crate name with `-` as `_`. */
export function lockedVersions(text: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const block of text.matchAll(/\[\[package\]\][\s\S]*?(?=\[\[package\]\]|$)/g)) {
    const name = /^name\s*=\s*"([^"]+)"/m.exec(block[0])?.[1];
    const version = /^version\s*=\s*"([^"]+)"/m.exec(block[0])?.[1];
    if (!name || !version) continue;
    const key = crateKey(name);
    map.set(key, [...(map.get(key) ?? []), version]);
  }
  return map;
}

const DEP_TABLE = /^(?:workspace\.)?(?:dependencies|dev-dependencies|build-dependencies)$/;

/** Version requirements a Cargo.toml declares, keyed like {@link lockedVersions}. `workspace = true` is `""`. */
export function cargoRequirements(text: string): Map<string, string> {
  const out = new Map<string, string>();
  let table = "";
  let inDep = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    const header = /^\[([^\]]+)\]/.exec(line);
    if (header) {
      table = header[1]!.replace(/"[^"]*"/g, "x");
      inDep = DEP_TABLE.test(table) || /\.dependencies$/.test(table);
      continue;
    }
    if (!inDep || !line || line.startsWith("[")) continue;
    const named = /^([A-Za-z0-9_-]+)\s*=\s*(.*)$/.exec(line);
    if (!named) continue;
    const key = crateKey(named[1]!);
    const rest = named[2]!.trim();
    const quoted = /^"([^"]+)"/.exec(rest);
    if (quoted) {
      out.set(key, quoted[1]!);
      continue;
    }
    const version = /version\s*=\s*"([^"]+)"/.exec(rest);
    if (version) out.set(key, version[1]!);
    else if (/workspace\s*=\s*true/.test(rest)) out.set(key, "");
  }
  return out;
}

const dirOf = (path: string): string => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

const parents = (file: string): string[] => {
  const dirs: string[] = [];
  let dir = dirOf(file);
  for (;;) {
    dirs.push(dir);
    if (!dir) break;
    dir = dirOf(dir);
  }
  return dirs;
};

const join = (dir: string, name: string): string => (dir ? `${dir}/${name}` : name);

/**
 * The crate versions a file's package installs: Cargo.lock's version for each requirement in the nearest
 * `[package]` Cargo.toml (a `workspace = true` requirement inherits the workspace's), and the requirement's
 * lower bound when there is no lockfile. Keys use `_`. Like package.json for npm, the nearest manifest wins.
 */
export function crateVersions(file: string, read: (path: string) => string | null): Record<string, string> {
  let manifest: string | null = null;
  let manifestText = "";
  for (const dir of parents(file)) {
    const path = join(dir, "Cargo.toml");
    const text = read(path);
    if (text && /^\s*\[package\]/m.test(text)) {
      manifest = path;
      manifestText = text;
      break;
    }
  }
  if (!manifest) return {};
  const required = cargoRequirements(manifestText);
  for (const [name, range] of [...required]) {
    if (range !== "") continue;
    for (const dir of parents(manifest)) {
      const text = read(join(dir, "Cargo.toml"));
      const inherited = text ? cargoRequirements(text).get(name) : undefined;
      if (inherited) {
        required.set(name, inherited);
        break;
      }
    }
  }
  let locked = new Map<string, string[]>();
  for (const dir of parents(manifest)) {
    const text = read(join(dir, "Cargo.lock"));
    if (!text) continue;
    locked = lockedVersions(text);
    break;
  }
  const out: Record<string, string> = {};
  for (const [name, range] of required) {
    if (!range) continue;
    const versions = (locked.get(name) ?? []).filter((version) => cargoSatisfies(version, range));
    const installed = versions.sort((a, b) => cmpCargo(b, a))[0] ?? cargoLower(range);
    if (installed) out[name] = installed;
  }
  return out;
}

/**
 * One fact per crate. When several facts name a crate, the installed version picks the one whose `versions`
 * range contains it (the most specific match). With no version, a `<x` fact wins over a `>=x` fact, so a
 * repository that does not say stays on the older default.
 */
export function pickRust(libraries: readonly LibrarySecurity[], installed: Record<string, string> = {}): LibrarySecurity[] {
  const groups = new Map<string, LibrarySecurity[]>();
  const rest: LibrarySecurity[] = [];
  for (const library of libraries) {
    const crate = library.rust?.crate;
    if (!crate) {
      rest.push(library);
      continue;
    }
    const key = crateKey(crate);
    groups.set(key, [...(groups.get(key) ?? []), library]);
  }
  const picked: LibrarySecurity[] = [];
  for (const [crate, facts] of groups) {
    const version = installed[crate] ?? installed[crate.replaceAll("_", "-")];
    picked.push(chooseRust(facts, version));
  }
  return [...picked, ...rest];
}

const specificity = (range: string): number => range.split(",").filter((part) => part.trim()).length * 100 + range.length;

function chooseRust(facts: readonly LibrarySecurity[], version: string | undefined): LibrarySecurity {
  if (facts.length === 1) return facts[0]!;
  if (version) {
    const matching = facts.filter((fact) => fact.rust?.versions && cargoSatisfies(version, fact.rust.versions));
    if (matching.length) return matching.sort((a, b) => specificity(b.rust!.versions!) - specificity(a.rust!.versions!))[0]!;
    return facts.find((fact) => !fact.rust?.versions) ?? facts[0]!;
  }
  return facts.find((fact) => fact.rust?.versions && /</.test(fact.rust.versions) && !/>=/.test(fact.rust.versions)) ?? facts.find((fact) => !fact.rust?.versions) ?? facts[0]!;
}
