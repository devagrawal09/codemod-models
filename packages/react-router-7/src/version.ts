// Which React Router a file's package declares, and where new code imports each kind of API from.

import { dependencies, semver } from "codemod/deps";

export interface Version {
  /** The package that decided it (`react-router`, else `react-router-dom`), or null when nothing declares either and the check is off. */
  package: string | null;
  /** The lockfile's installed version, else the declared range's lowest version. */
  installed: string | null;
  /** The package's directory, relative to the target ("." for the root). */
  dir: string;
}

/** Where new code imports each kind of API from. */
export const MODULES_FOR = {
  components: "react-router",
  server: "react-router",
  config: "@react-router/dev/routes",
  fsRoutes: "@react-router/fs-routes",
} as const;

export type ApiKind = keyof typeof MODULES_FOR;

/** `react-router` first; `react-router-dom` 7 is its compatibility re-export. */
const DECIDING = ["react-router", "react-router-dom"] as const;

/**
 * The React Router version of the nearest package at or above `file` that
 * declares `react-router` (else `react-router-dom`): the lockfile's installed
 * version first, else the range's lowest version. Throws unless it is 7,
 * when `check` is on.
 */
export function detectVersion(file: string, check: boolean): Version {
  const packages = dependencies()
    .packages({ all: true })
    .filter((p) => p.dir === "." || file === p.dir || file.startsWith(p.dir + "/"))
    .sort((a, b) => b.dir.length - a.dir.length);
  for (const pkg of packages) {
    const name = DECIDING.find((n) => pkg.declaration(n));
    if (!name) continue;
    const decl = pkg.declaration(name)!;
    let installed: string | null = null;
    try {
      installed = decl.installed()?.version ?? null;
      if (installed && decl.accepts(installed) === false) installed = null;
    } catch {
      installed = null;
    }
    const version = installed ?? decl.minVersion();
    if (check && (!version || semver.major(version) !== 7))
      throw new Error(
        `reactRouter: ${file}: ${pkg.manifest} declares ${name} ${decl.range}, not React Router 7; pass reactRouter({ checkVersion: false }) to read it anyway`,
      );
    return { package: name, installed: version, dir: pkg.dir };
  }
  if (check)
    throw new Error(`reactRouter: no package.json at or above ${file} declares react-router or react-router-dom; pass reactRouter({ checkVersion: false }) to read it anyway`);
  return { package: null, installed: null, dir: packages[0]?.dir ?? "." };
}
