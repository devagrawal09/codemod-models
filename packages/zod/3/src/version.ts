import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

const MAJOR = 3;
const SKIP = "pass zod({ checkVersion: false }) to read it anyway";

/**
 * The modules that serve the Zod 3 API in `node`'s file. The `zod` package
 * decides: on 3.x, `zod` itself (and `zod/v3` from 3.25); on a later
 * package major, only `zod/v3`, which the package keeps for Zod 3 code.
 * Throws when no package.json at or above the file declares `zod`, or when
 * its version serves no Zod 3 API. `cache` remembers each file's answer.
 */
export function zod3Modules(node: SgNode, cache: Map<string, string[]>): string[] {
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
  if (major === MAJOR) modules = minor >= 25 ? ["zod", "zod/v3"] : ["zod"];
  else if (major > MAJOR) modules = ["zod/v3"];
  else {
    const found = installed ? `${declaration.range} (installed ${installed})` : declaration.range;
    throw new Error(
      `${path}: ${declaration.package.manifest} declares zod ${found}; zod() reads Zod ${MAJOR} (${SKIP})`,
    );
  }
  cache.set(path, modules);
  return modules;
}

/** Every module that has served the Zod 3 API, for `checkVersion: false`. */
export const ALL_ZOD3_MODULES = ["zod", "zod/v3"];

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}
