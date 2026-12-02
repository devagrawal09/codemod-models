import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

const MAJOR = 4;
const SKIP = "pass zod({ checkVersion: false }) to read it anyway";

const ROOT_MODULES = ["zod", "zod/mini"];
const SUBPATH_MODULES = ["zod/v4", "zod/v4/mini", "zod/v4-mini", "zod/v4/core"];

/** Every module that serves the Zod 4 API, for `checkVersion: false`. */
export const ALL_ZOD4_MODULES = [...ROOT_MODULES, ...SUBPATH_MODULES];

/**
 * The modules that serve the Zod 4 API in `node`'s file. The `zod` package
 * decides: on 4.x, `zod`, `zod/mini` and the `zod/v4` subpaths; packages
 * from 3.25 serve it only under the `zod/v4` subpaths. Throws when no
 * package.json at or above the file declares `zod`, or when its version
 * serves no Zod 4 API. `cache` remembers each file's answer.
 */
export function zod4Modules(node: SgNode, cache: Map<string, string[]>): string[] {
  const path = node.getRoot().relativeFilename();
  const cached = cache.get(path);
  if (cached) return cached;

  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => isAtOrAbove(pkg.dir, path) && pkg.declaration("zod"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("zod");
  if (!declaration) {
    throw new Error(`${path}: no package.json at or above it declares zod; zod() reads Zod ${MAJOR} (${SKIP})`);
  }
  let installed: string | null = null;
  try {
    installed = declaration.installed()?.version ?? null;
  } catch {
    installed = null; // No readable lockfile: the range decides.
  }
  if (installed && declaration.accepts(installed) === false) installed = null;
  const version = installed ?? declaration.minVersion();
  const [major, minor] = (version ?? "").split(".").map(Number);

  let modules: string[];
  if (major === MAJOR) modules = ALL_ZOD4_MODULES;
  else if (major === MAJOR - 1 && minor >= 25) modules = SUBPATH_MODULES;
  else {
    const found = installed ? `${declaration.range} (installed ${installed})` : declaration.range;
    throw new Error(
      `${path}: ${declaration.package.manifest} declares zod ${found}; zod() reads Zod ${MAJOR} (${SKIP})`,
    );
  }
  cache.set(path, modules);
  return modules;
}

/** True when the file's package serves Zod 4 from the root `zod` module. */
export function servesRoot(modules: readonly string[]): boolean {
  return modules.includes("zod");
}

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}
