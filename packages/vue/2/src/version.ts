import type { SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";

import { blockOf } from "./sfc.ts";

const checkedFiles = new Set<string>();

/**
 * Throws unless `node`'s file is written for Vue 2: the version the lockfile
 * installs for the nearest package.json that declares `vue`, else the lowest
 * version its range accepts. Nodes of a .vue file's blocks count as the file's.
 */
export function checkMajor(node: SgNode): void {
  const block = blockOf(node);
  const file = block ? block.file : (node.getRoot().relativeFilename?.() ?? node.getRoot().filename());
  const skip = "pass vue({ checkVersion: false }) to read it anyway";
  if (!file) throw new Error(`this node is parsed text, not a file, so its Vue version is unknown; ${skip}`);
  if (checkedFiles.has(file)) return;
  const deps = dependencies();
  const declaration = deps.packageOf(file, { all: true })?.declaration("vue") ?? deps.declarations("vue")[0];
  if (!declaration) throw new Error(`${file}: no package.json declares vue, so its version is unknown; ${skip}`);
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    // A bumped range not installed yet: the manifest is the intent.
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  if (Number((version ?? "").split(".")[0]) !== 2) {
    throw new Error(`${file}: this model reads Vue 2, but ${declaration.package.manifest} declares vue ${declaration.range}; ${skip}`);
  }
  checkedFiles.add(file);
}
