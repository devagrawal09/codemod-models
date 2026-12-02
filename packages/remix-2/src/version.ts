// Which Remix a file's package declares, and where new code imports each kind of API from.

import { dependencies, semver } from "codemod/deps";

export interface Version {
  /** The package that decided it (`@remix-run/react`), or null when nothing declares it and the check is off. */
  package: string | null;
  /** The lockfile's installed version, else the declared range's lowest version. */
  installed: string | null;
  /** The package's directory, relative to the target ("." for the root). */
  dir: string;
}

/** Where new code imports each kind of API from. */
export const MODULES_FOR = {
  components: "@remix-run/react",
  server: "@remix-run/node",
} as const;

export type ApiKind = keyof typeof MODULES_FOR;

const DECIDING = "@remix-run/react";

/**
 * The Remix version of the nearest package at or above `file` that declares
 * `@remix-run/react`: the lockfile's installed version first, else the
 * range's lowest version. Throws unless it is 2, when `check` is on.
 */
export function detectVersion(file: string, check: boolean): Version {
  const packages = dependencies()
    .packages({ all: true })
    .filter((p) => p.dir === "." || file === p.dir || file.startsWith(p.dir + "/"))
    .sort((a, b) => b.dir.length - a.dir.length);
  for (const pkg of packages) {
    const decl = pkg.declaration(DECIDING);
    if (!decl) continue;
    let installed: string | null = null;
    try {
      installed = decl.installed()?.version ?? null;
      if (installed && decl.accepts(installed) === false) installed = null;
    } catch {
      installed = null;
    }
    const version = installed ?? decl.minVersion();
    if (check && (!version || semver.major(version) !== 2))
      throw new Error(`remix: ${file}: ${pkg.manifest} declares ${DECIDING} ${decl.range}, not Remix 2; pass remix({ checkVersion: false }) to read it anyway`);
    return { package: DECIDING, installed: version, dir: pkg.dir };
  }
  if (check) throw new Error(`remix: no package.json at or above ${file} declares ${DECIDING}; pass remix({ checkVersion: false }) to read it anyway`);
  return { package: null, installed: null, dir: packages[0]?.dir ?? "." };
}
