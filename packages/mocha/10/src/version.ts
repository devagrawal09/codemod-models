// Which Mocha a file's project declares, and where its config is.

import { dependencies, semver } from "codemod/deps";
import { configFilesIn, packageJsonConfigIn } from "./config.ts";

export const MAJOR = 10;

export interface Project {
  /** The project's directory, relative to the target ("." for the root). */
  dir: string;
  /** The package.json declaring `mocha`, or null for a project only a .mocharc marks. */
  manifest: string | null;
  /** The lockfile's installed version, else the declared range's lowest; null when nothing declares mocha. */
  version: string | null;
  /** The .mocharc.* files in the project's directory, in the order Mocha picks them. */
  configFiles: string[];
  /** The package.json has a "mocha" key. */
  packageJsonConfig: boolean;
}

type Pkg = ReturnType<ReturnType<typeof dependencies>["packages"]>[number];

function versionOf(pkg: Pkg): string | null | undefined {
  const decl = pkg.declaration("mocha");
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
  return { dir, manifest, version, configFiles: configFilesIn(dir), packageJsonConfig: packageJsonConfigIn(dir) };
}

/** Packages declaring Mocha 10 (any major with `check` off). */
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
 * The project of `file`: the nearest directory at or above it whose
 * package.json declares `mocha` or has a "mocha" key, or that holds a
 * .mocharc.*. Throws when the package declares another major, or when
 * nothing marks a Mocha project, while `check` is on.
 */
export function projectOf(file: string, check: boolean): Project {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(file)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (pkg && version !== undefined) {
      if (check && (!version || semver.major(version) !== MAJOR))
        throw new Error(`mocha: ${file}: ${pkg.manifest} declares mocha ${pkg.declaration("mocha")!.range}, not Mocha 10; pass mocha({ checkVersion: false }) to read it anyway`);
      return project(dir, pkg.manifest, version);
    }
    if ((pkg && packageJsonConfigIn(dir)) || configFilesIn(dir).length) return project(dir, null, null);
  }
  if (check) throw new Error(`mocha: nothing at or above ${file} declares mocha or holds a .mocharc; pass mocha({ checkVersion: false }) to read it anyway`);
  const nearest = ancestors(file).find((d) => packages.some((p) => p.dir === d)) ?? ".";
  return project(nearest, null, null);
}
