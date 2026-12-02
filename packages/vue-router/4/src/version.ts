import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

import { blockOf } from "./sfc.ts";

const MAJOR = 4;
const checkedFiles = new Set<string>();

/**
 * Throws unless `node`'s file is written for Vue Router 4: the version the
 * lockfile installs for the nearest package.json that declares `vue-router`,
 * else the lowest version its range accepts. Nodes of a .vue file's blocks
 * count as the file's.
 */
export function checkMajor(node: SgNode): void {
  const block = blockOf(node);
  const file = block ? block.file : (node.getRoot().relativeFilename?.() ?? node.getRoot().filename());
  const skip = "pass vueRouter({ checkVersion: false }) to read it anyway";
  if (!file) throw new Error(`this node is parsed text, not a file, so its Vue Router version is unknown; ${skip}`);
  if (checkedFiles.has(file)) return;
  const declaration = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || file.startsWith(`${pkg.dir}/`)) && pkg.declaration("vue-router"))
    .sort((a, b) => b.dir.length - a.dir.length)[0]
    ?.declaration("vue-router");
  if (!declaration) throw new Error(`${file}: no package.json at or above it declares vue-router, so its version is unknown; ${skip}`);
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    // A bumped range not installed yet: the manifest is the intent.
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  if (Number((version ?? "").split(".")[0]) !== MAJOR) {
    throw new Error(`${file}: this model reads Vue Router ${MAJOR}, but ${declaration.package.manifest} declares vue-router ${declaration.range}; ${skip}`);
  }
  checkedFiles.add(file);
}
