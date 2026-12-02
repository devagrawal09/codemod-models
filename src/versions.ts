import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

/** The majors this model knows: nuqs's current and previous. */
export type Major = 1 | 2;
export const MAJORS: readonly Major[] = [1, 2];

/** What changes between majors, as data. */
export interface MajorTable {
  /** Modules that export nuqs's APIs. */
  modules: readonly string[];
  /** `queryTypes.integer` and friends exist (deprecated in 1.x, removed in 2). */
  queryTypes: boolean;
  /** An `<NuqsAdapter>` from `nuqs/adapters/*` must wrap the app. */
  adapterRequired: boolean;
  /** Option names `withOptions()`, `useQueryState()` and `useQueryStates()` accept. */
  options: readonly string[];
  /** Exports that read the URL on the server. */
  serverReaders: readonly string[];
}

const COMMON_OPTIONS = ["history", "shallow", "scroll", "throttleMs", "startTransition", "clearOnDefault"];

export const TABLES: Record<Major, MajorTable> = {
  1: {
    modules: ["nuqs", "nuqs/server", "nuqs/parsers"],
    queryTypes: true,
    adapterRequired: false,
    options: COMMON_OPTIONS,
    serverReaders: ["createSearchParamsCache"],
  },
  2: {
    modules: ["nuqs", "nuqs/server", "nuqs/testing"],
    queryTypes: false,
    adapterRequired: true,
    options: [...COMMON_OPTIONS, "limitUrlUpdates"],
    serverReaders: ["createSearchParamsCache", "createLoader"],
  },
};

/**
 * nuqs's major for `node`'s file: the nearest package.json at or above the
 * file that declares `nuqs` decides. The lockfile's installed version wins,
 * unless the manifest no longer accepts it, then the range's lowest version.
 */
export function majorOf(node: SgNode, forced: Major | undefined, detected: Map<string, Major>): Major {
  if (forced !== undefined) return forced;
  const path = node.getRoot().relativeFilename();
  const known = detected.get(path);
  if (known) return known;

  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => isAtOrAbove(pkg.dir, path) && pkg.declaration("nuqs"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("nuqs");
  if (!declaration) {
    throw new Error(`${path}: no package.json at or above it declares nuqs; pass nuqs({ version: 1 | 2 })`);
  }
  let installed: string | null = null;
  try {
    installed = declaration.installed()?.version ?? null;
  } catch {
    installed = null; // No readable lockfile: the range decides.
  }
  if (installed && declaration.accepts(installed) === false) installed = null;
  const version = installed ?? declaration.minVersion();
  const major = version === null ? NaN : Number(version.split(".")[0]);
  if (!MAJORS.includes(major as Major)) {
    throw new Error(
      `${path}: ${declaration.package.manifest} has nuqs ${declaration.range}; this model knows nuqs ${MAJORS.join(" and ")} (pass nuqs({ version }) to force one)`,
    );
  }
  detected.set(path, major as Major);
  return major as Major;
}

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}
