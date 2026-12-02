import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

const MAJOR = 1;
const SKIP = "pass nuqs1({ checkVersion: false }) to read it anyway";

/**
 * Throws unless `node`'s file is on nuqs 1: the nearest package.json at or
 * above the file that declares `nuqs` decides. The lockfile's installed
 * version wins, unless the manifest no longer accepts it, then the range's
 * lowest version. `checked` remembers files that passed.
 */
export function checkMajor(node: SgNode, checked: Set<string>): void {
  const path = node.getRoot().relativeFilename();
  if (checked.has(path)) return;

  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => isAtOrAbove(pkg.dir, path) && pkg.declaration("nuqs"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("nuqs");
  if (!declaration) {
    throw new Error(`${path}: no package.json at or above it declares nuqs; nuqs1() reads nuqs ${MAJOR} (${SKIP})`);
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
    const found = installed ? `${declaration.range} (installed ${installed})` : declaration.range;
    throw new Error(
      `${path}: ${declaration.package.manifest} declares nuqs ${found}; nuqs1() reads nuqs ${MAJOR} (${SKIP})`,
    );
  }
  checked.add(path);
}

function isAtOrAbove(dir: string, path: string): boolean {
  return dir === "." || path.startsWith(`${dir}/`);
}
