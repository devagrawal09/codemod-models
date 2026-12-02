import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

/** The majors this model knows: React's current and previous. */
export type Major = 18 | 19;
export const MAJORS: readonly Major[] = [18, 19];

/** What changes between majors, as data. */
export interface MajorTable {
  /** Hooks `react` exports. */
  hooks: readonly string[];
  /** Hooks `react-dom` exports. */
  domHooks: readonly string[];
  /** `<Ctx value>` provides a context (19), not only `<Ctx.Provider value>`. */
  contextAsProvider: boolean;
  /** `use(Ctx)` reads a context. */
  useReadsContext: boolean;
  /** `ref` reaches a function component as a prop. */
  refIsProp: boolean;
}

const COMMON_HOOKS = [
  "useState",
  "useReducer",
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
  "useMemo",
  "useCallback",
  "useRef",
  "useContext",
  "useImperativeHandle",
  "useDebugValue",
  "useId",
  "useTransition",
  "useDeferredValue",
  "useSyncExternalStore",
];

export const TABLES: Record<Major, MajorTable> = {
  18: {
    hooks: COMMON_HOOKS,
    domHooks: [],
    contextAsProvider: false,
    useReadsContext: false,
    refIsProp: false,
  },
  19: {
    hooks: [...COMMON_HOOKS, "use", "useActionState", "useOptimistic"],
    domHooks: ["useFormStatus"],
    contextAsProvider: true,
    useReadsContext: true,
    refIsProp: true,
  },
};

/**
 * React's major for `node`'s file: the nearest package.json at or above the
 * file that declares `react` decides. The version the lockfile installs wins,
 * unless the manifest no longer accepts it (a bump not installed yet), then
 * the range's lowest version.
 */
export function majorOf(
  node: SgNode,
  forced: Major | undefined,
  detected: Map<string, Major>,
): Major {
  if (forced !== undefined) return forced;
  const path = node.getRoot().relativeFilename();
  const known = detected.get(path);
  if (known) return known;

  const deps = dependencies();
  const owners = deps
    .packages({ all: true })
    .filter((pkg) => isAtOrAbove(pkg.dir, path) && pkg.declaration("react"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("react");
  if (!declaration) {
    throw new Error(
      `${path}: no package.json at or above it declares react; pass react({ version: 18 | 19 })`,
    );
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
      `${path}: ${declaration.package.manifest} has react ${declaration.range}; this model knows React ${MAJORS.join(" and ")} (pass react({ version }) to force one)`,
    );
  }
  detected.set(path, major as Major);
  return major as Major;
}

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}
