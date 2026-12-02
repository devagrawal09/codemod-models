import { dependencies } from "codemod/deps";
import type { SgNode, SgRoot } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

const checked = new Set<string>();

/**
 * Throws unless `node`'s file is written for Express 4: the version the
 * lockfile installs for the nearest package.json that declares `express`,
 * else the lowest version its range accepts. Checked once per file.
 */
export function checkMajor(node: SgNode): void {
  const root: SgRoot = node.getRoot();
  const file = fileOf(node);
  if (checked.has(root.filename())) return;
  const deps = dependencies();
  const pkg = deps.packageOf(file, { all: true });
  const declaration = pkg?.declaration("express") ?? deps.declarations("express")[0];
  const skip = "pass express({ checkVersion: false }) to read it anyway";
  if (!declaration) throw new Error(`${file}: no package.json declares express, so its version is unknown; ${skip}`);
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    // A bumped range not installed yet: the manifest is the intent.
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  if (Number((version ?? "").split(".")[0]) !== 4) {
    throw new Error(`${file}: this model reads Express 4, but ${declaration.package.manifest} declares express ${declaration.range}; ${skip}`);
  }
  checked.add(root.filename());
}
