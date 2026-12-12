// Which Vitest a file's project declares, and the project's config.

import { dependencies, semver } from "codemod/deps";
import { configFileIn } from "./config.ts";

export const MAJOR = 3;

export interface Project {
  /** The project's directory, relative to the target ("." for the root). */
  dir: string;
  /** The package.json declaring `vitest`, or null for a project only a config file marks. */
  manifest: string | null;
  /** The lockfile's installed version, else the declared range's lowest; null when nothing declares vitest. */
  version: string | null;
  /** The config file Vitest loads for the project, or null. */
  configFile: string | null;
}

function versionOf(pkg: ReturnType<ReturnType<typeof dependencies>["packages"]>[number]): string | null | undefined {
  const decl = pkg.declaration("vitest");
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

/** Packages declaring Vitest 3 (any major with `check` off). */
export function findProjects(check: boolean): Project[] {
  const out: Project[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const version = versionOf(pkg);
    if (version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR)) continue;
    out.push({ dir: pkg.dir, manifest: pkg.manifest, version, configFile: configFileIn(pkg.dir) });
  }
  return out;
}

function ancestors(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  const out: string[] = [];
  for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join("/"));
  out.push(".");
  return out;
}

/**
 * The project of `file`: the nearest package at or above it declaring
 * `vitest`, else the nearest directory with a Vitest or Vite config. Throws
 * when the package declares another major, or nothing marks a Vitest
 * project, while `check` is on.
 */
export function projectOf(file: string, check: boolean): Project {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(file)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (pkg && version !== undefined) {
      if (check && (!version || semver.major(version) !== MAJOR))
        throw new Error(`vitest: ${file}: ${pkg.manifest} declares vitest ${pkg.declaration("vitest")!.range}, not Vitest 3; pass vitest({ checkVersion: false }) to read it anyway`);
      return { dir, manifest: pkg.manifest, version, configFile: configFileIn(dir) };
    }
    const configFile = configFileIn(dir);
    if (configFile && /(^|\/)vitest\.config\./.test(configFile)) return { dir, manifest: null, version: null, configFile };
  }
  if (check) throw new Error(`vitest: no package.json at or above ${file} declares vitest; pass vitest({ checkVersion: false }) to read it anyway`);
  const nearest = ancestors(file).find((d) => packages.some((p) => p.dir === d)) ?? ".";
  return { dir: nearest, manifest: null, version: null, configFile: configFileIn(nearest) };
}
