// Which React Router a file's package declares, and where new code imports each kind of API from.

import { dependencies, semver } from "codemod/deps";

export interface Version {
  /** The package that decided it (`react-router-dom` or `react-router`), or null when nothing declares one and the check is off. */
  package: string | null;
  /** The lockfile's installed version, else the declared range's lowest version. */
  installed: string | null;
  /** The package's directory, relative to the target ("." for the root). */
  dir: string;
}

/** Where new code imports each kind of API from. */
export const MODULES_FOR = {
  components: "react-router-dom",
  server: "react-router-dom",
} as const;

export type ApiKind = keyof typeof MODULES_FOR;

const DECIDING = ["react-router-dom", "react-router"] as const;

/** The packages in the target that declare React Router 5 (any major, with `check` off), as versions. */
export function findVersions(check: boolean): Version[] {
  const out: Version[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    for (const name of DECIDING) {
      const decl = pkg.declaration(name);
      if (!decl) continue;
      let installed: string | null = null;
      try {
        installed = decl.installed()?.version ?? null;
        if (installed && decl.accepts(installed) === false) installed = null;
      } catch {
        installed = null;
      }
      const version = installed ?? decl.minVersion();
      if (!check || (version && semver.major(version) === 5)) out.push({ package: name, installed: version, dir: pkg.dir });
      break;
    }
  }
  return out;
}

/**
 * The React Router version of the nearest package at or above `file` that
 * declares `react-router-dom` or `react-router`: the lockfile's installed
 * version first, else the range's lowest version. Throws unless it is 5,
 * when `check` is on.
 */
export function detectVersion(file: string, check: boolean): Version {
  const packages = dependencies()
    .packages({ all: true })
    .filter((p) => p.dir === "." || file === p.dir || file.startsWith(p.dir + "/"))
    .sort((a, b) => b.dir.length - a.dir.length);
  for (const pkg of packages) {
    for (const name of DECIDING) {
      const decl = pkg.declaration(name);
      if (!decl) continue;
      let installed: string | null = null;
      try {
        installed = decl.installed()?.version ?? null;
        if (installed && decl.accepts(installed) === false) installed = null;
      } catch {
        installed = null;
      }
      const version = installed ?? decl.minVersion();
      if (check && (!version || semver.major(version) !== 5))
        throw new Error(
          `reactRouter: ${file}: ${pkg.manifest} declares ${name} ${decl.range}, not React Router 5; pass reactRouter({ checkVersion: false }) to read it anyway`,
        );
      return { package: name, installed: version, dir: pkg.dir };
    }
  }
  if (check)
    throw new Error(
      `reactRouter: no package.json at or above ${file} declares react-router-dom or react-router; pass reactRouter({ checkVersion: false }) to read it anyway`,
    );
  return { package: null, installed: null, dir: packages[0]?.dir ?? "." };
}
