// Which React Router a file's package uses, and what differs between majors.

import { dependencies, semver } from "codemod/deps";

/** `7` (React Router 7), `6` (React Router 6), or `"remix-2"` (Remix 2, the framework React Router 7 absorbed). */
export type VersionOption = 6 | 7 | "remix-2";

export interface Version {
  /** The major, as `reactRouter({ version })` takes it. */
  version: VersionOption;
  /** `react-router` for 6 and 7, `remix` for Remix 2. */
  lineage: "react-router" | "remix";
  /** The package that decided it, and its version (`null` when forced). */
  package: string | null;
  installed: string | null;
  /** The package's directory, relative to the target ("." for the root). */
  dir: string;
}

/** Per major: where new code imports each kind of API from. */
export const TABLES = {
  7: {
    components: "react-router",
    server: "react-router",
    config: "@react-router/dev/routes",
    fsRoutes: "@react-router/fs-routes",
  },
  6: {
    components: "react-router-dom",
    server: "react-router-dom",
    config: null,
    fsRoutes: null,
  },
  "remix-2": {
    components: "@remix-run/react",
    server: "@remix-run/node",
    config: null,
    fsRoutes: null,
  },
} as const;

const DECIDING = ["react-router", "react-router-dom", "@remix-run/react"] as const;

/**
 * The React Router version of the nearest package at or above `file` that
 * declares one of `react-router`, `react-router-dom` or `@remix-run/react`:
 * the lockfile's installed version first, else the range's lowest version.
 */
export function detectVersion(file: string, forced?: VersionOption): Version {
  const deps = dependencies();
  const packages = deps
    .packages({ all: true })
    .filter((p) => p.dir === "." || file === p.dir || file.startsWith(p.dir + "/"))
    .sort((a, b) => b.dir.length - a.dir.length);
  if (forced !== undefined) {
    if (!(forced in TABLES)) throw new Error(`reactRouter: unknown version ${JSON.stringify(forced)}; use 6, 7 or "remix-2"`);
    return { version: forced, lineage: forced === "remix-2" ? "remix" : "react-router", package: null, installed: null, dir: packages[0]?.dir ?? "." };
  }
  for (const pkg of packages) {
    for (const name of DECIDING) {
      const decl = pkg.declaration(name);
      if (!decl) continue;
      let installed: string | null = null;
      try {
        installed = decl.installed()?.version ?? null;
      } catch {
        installed = null;
      }
      const version = installed ?? decl.minVersion();
      const major = version ? semver.major(version) : null;
      const decided = decide(name, major);
      if (decided) return { version: decided, lineage: decided === "remix-2" ? "remix" : "react-router", package: name, installed: version, dir: pkg.dir };
      throw new Error(
        `reactRouter: ${pkg.manifest} declares ${name} ${decl.range}, which this model doesn't cover (React Router 6 and 7, Remix 2); pass reactRouter({ version }) to force one`,
      );
    }
  }
  throw new Error(
    `reactRouter: no package.json at or above ${file} declares react-router, react-router-dom or @remix-run/react; pass reactRouter({ version: 7 }) to force one`,
  );
}

function decide(name: (typeof DECIDING)[number], major: number | null): VersionOption | null {
  if (name === "@remix-run/react") return major === 2 ? "remix-2" : null;
  if (major === 7) return 7;
  if (major === 6) return 6;
  return null;
}
