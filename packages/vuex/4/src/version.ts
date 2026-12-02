import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

import { fileOf } from "./syntax.ts";

const MAJOR = 4;
const SKIP = "pass vuex({ checkVersion: false }) to read it anyway";

/**
 * Throws unless the nearest package.json at or above `node`'s file declares
 * a `vuex` on 4.x (the lockfile's installed version first, else the range's
 * lowest). `checked` remembers files that passed.
 */
export function checkVuex4(node: SgNode, checked: Set<string>): void {
  const path = fileOf(node);
  if (checked.has(path)) return;
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("vuex"))
    .sort((a, b) => b.dir.length - a.dir.length);
  const declaration = owners[0]?.declaration("vuex");
  if (!declaration) throw new Error(`${path}: no package.json at or above it declares vuex; vuex() reads Vuex ${MAJOR} (${SKIP})`);
  let installed: string | null = null;
  try {
    installed = declaration.installed()?.version ?? null;
  } catch {
    installed = null; // No readable lockfile: the range decides.
  }
  if (installed && declaration.accepts(installed) === false) installed = null;
  const version = installed ?? declaration.minVersion();
  if (Number((version ?? "").split(".")[0]) !== MAJOR) {
    const found = installed ? `${declaration.range} (installed ${installed})` : declaration.range;
    throw new Error(`${path}: ${declaration.package.manifest} declares vuex ${found}; vuex() reads Vuex ${MAJOR} (${SKIP})`);
  }
  checked.add(path);
}
