// Which Sinon a file's project declares.

import { dependencies, semver } from "codemod/deps";

export const MAJOR = 19;

export interface Project {
  /** The project's directory, relative to the target ("." for the root). */
  dir: string;
  /** The package.json declaring `sinon`; null when nothing does (`checkVersion: false`). */
  manifest: string | null;
  /** The lockfile's installed version, else the declared range's lowest; null when nothing declares sinon. */
  version: string | null;
}

type Pkg = ReturnType<ReturnType<typeof dependencies>["packages"]>[number];

function versionOf(pkg: Pkg): string | null | undefined {
  const decl = pkg.declaration("sinon");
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

function project(dir: string, manifest: string | null, version: string | null): Project {
  return { dir, manifest, version };
}

/** Packages declaring Sinon 19 (any major with `check` off). */
export function findProjects(check: boolean): Project[] {
  const out: Project[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const version = versionOf(pkg);
    if (version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR)) continue;
    out.push(project(pkg.dir, pkg.manifest, version));
  }
  return out;
}

export function ancestors(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  const out: string[] = [];
  for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join("/"));
  out.push(".");
  return out;
}

/**
 * The project of `file`: the nearest package at or above it declaring
 * `sinon`. Throws when it declares another major, or when nothing declares
 * sinon, while `check` is on.
 */
export function projectOf(file: string, check: boolean): Project {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(file)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (pkg && version !== undefined) {
      if (check && (!version || semver.major(version) !== MAJOR))
        throw new Error(`sinon: ${file}: ${pkg.manifest} declares sinon ${pkg.declaration("sinon")!.range}, not Sinon 19; pass sinon({ checkVersion: false }) to read it anyway`);
      return project(dir, pkg.manifest, version);
    }
  }
  if (check) throw new Error(`sinon: nothing at or above ${file} declares sinon; pass sinon({ checkVersion: false }) to read it anyway`);
  const nearest = ancestors(file).find((d) => packages.some((p) => p.dir === d)) ?? ".";
  return project(nearest, null, null);
}
