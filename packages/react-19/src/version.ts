import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

/** The React major this model reads and writes. */
export const MAJOR = 19;

/** React's own hooks, by module. */
export const HOOKS = {
  react: [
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
    "use",
    "useActionState",
    "useOptimistic",
  ],
  "react-dom": ["useFormStatus"],
} as const satisfies Record<string, readonly string[]>;

/**
 * Throws unless `node`'s file is on React `MAJOR`: the nearest package.json at
 * or above the file that declares `react` decides. The version the lockfile
 * installs wins, unless the manifest no longer accepts it (a bump not
 * installed yet), then the range's lowest version.
 */
export function checkMajor(node: SgNode, checked: Set<string>): void {
  const path = node.getRoot().relativeFilename();
  if (checked.has(path)) return;
  const skip = `pass react({ checkVersion: false }) to skip this check`;

  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => isAtOrAbove(pkg.dir, path) && pkg.declaration("react"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("react");
  if (!declaration) {
    throw new Error(`${path}: no package.json at or above it declares react, and this model reads React ${MAJOR} code; ${skip}`);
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
  if (major !== MAJOR) {
    throw new Error(
      `${path}: ${declaration.package.manifest} has react ${declaration.range}, and this model reads React ${MAJOR} code; ${skip}`,
    );
  }
  checked.add(path);
}

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}

/**
 * `api` with every helper checking the file of its first argument (a node, or
 * a record's `node`) the first time it sees that file. A helper is the only
 * place the model learns which file it is working on.
 */
export function checked<T extends Record<string, (...args: never[]) => unknown>>(
  api: T,
  check: ((node: SgNode) => void) | null,
): T {
  if (!check) return api;
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(api)) {
    out[name] = (...args: unknown[]) => {
      const node = nodeOf(args[0]);
      if (node) check(node);
      return (fn as (...a: unknown[]) => unknown)(...args);
    };
  }
  return out as T;
}

function nodeOf(value: unknown): SgNode | null {
  if (!value || typeof value !== "object") return null;
  if (typeof (value as SgNode).getRoot === "function") return value as SgNode;
  const inner = (value as { node?: unknown }).node;
  return inner && typeof (inner as SgNode).getRoot === "function" ? (inner as SgNode) : null;
}
