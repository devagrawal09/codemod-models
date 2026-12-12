// Which ESLint a path's package declares, and what an installed plugin or config says it supports.

import { dependencies, semver } from "codemod/deps";
import { join, readText } from "./ast.ts";

export const MAJOR = 8;

export interface Project {
  /** The package's directory, relative to the target ("." for the root). */
  dir: string;
  /** Its package.json. */
  manifest: string;
  /** The lockfile's installed version, else the declared range's lowest; null when the range can't be read. */
  version: string | null;
  /** The declared range. */
  range: string;
}

type Pkg = ReturnType<ReturnType<typeof dependencies>["packages"]>[number];

function versionOf(pkg: Pkg): string | null | undefined {
  const decl = pkg.declaration("eslint");
  if (!decl) return undefined;
  let installed: string | null = null;
  try {
    installed = decl.installed()?.version ?? null;
    if (installed && decl.accepts(installed) === false) installed = null;
  } catch {
    installed = null;
  }
  return installed ?? decl.minVersion();
}

export function ancestors(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  const out: string[] = [];
  for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join("/"));
  out.push(".");
  return out;
}

/** Packages declaring ESLint 8 (any major with `check` off). */
export function findProjects(check: boolean): Project[] {
  const out: Project[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const version = versionOf(pkg);
    if (version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR)) continue;
    out.push({ dir: pkg.dir, manifest: pkg.manifest, version, range: pkg.declaration("eslint")!.range });
  }
  return out;
}

/**
 * The package of `path`: the nearest directory at or above it whose
 * package.json declares `eslint`. Throws when it declares another major, or
 * when nothing declares eslint, while `check` is on; null then otherwise.
 */
export function projectOf(path: string, check: boolean): Project | null {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(path)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (!pkg || version === undefined) continue;
    const range = pkg.declaration("eslint")!.range;
    if (check && (!version || semver.major(version) !== MAJOR))
      throw new Error(`eslint: ${path}: ${pkg.manifest} declares eslint ${range}, not ESLint 8; pass eslint({ checkVersion: false }) to read it anyway`);
    return { dir, manifest: pkg.manifest, version, range };
  }
  if (check) throw new Error(`eslint: nothing at or above ${path} declares eslint; pass eslint({ checkVersion: false }) to read it anyway`);
  return null;
}

export interface InstalledPackage {
  /** The npm package. */
  package: string;
  /** Its version in node_modules (nearest to `from`), or null when it isn't installed. */
  version: string | null;
  /** Its `peerDependencies.eslint` range, or null. */
  eslintPeer: string | null;
  /** Whether that range takes ESLint 9: null when it isn't installed or declares no peer. */
  acceptsEslint9: boolean | null;
}

/** What node_modules says about a plugin, parser or shareable config, looked up from `from`'s directory. */
export function installedPackage(name: string, from = "."): InstalledPackage {
  for (const dir of from === "." || from === "" ? ["."] : ancestors(`${from}/x`)) {
    const raw = readText(join(dir, `node_modules/${name}/package.json`));
    if (raw === undefined) continue;
    try {
      const json = JSON.parse(raw);
      const peer = typeof json?.peerDependencies?.eslint === "string" ? (json.peerDependencies.eslint as string) : null;
      const accepts = peer === null ? null : semver.satisfies("9.0.0", peer) === true || semver.satisfies("9.30.0", peer) === true;
      return { package: name, version: typeof json?.version === "string" ? json.version : null, eslintPeer: peer, acceptsEslint9: accepts };
    } catch {
      break;
    }
  }
  return { package: name, version: null, eslintPeer: null, acceptsEslint9: null };
}
