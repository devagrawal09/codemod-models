import { dependencies } from "codemod/deps";
import type { SgNode, SgRoot } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

const checked = new WeakSet<SgRoot>();

/**
 * Throws unless `node`'s file is written for Drizzle ORM 1.x: the version the
 * lockfile installs for the nearest package.json that declares `drizzle-orm`,
 * else the lowest version its range accepts. Checked once per file.
 */
export function checkMajor(node: SgNode): void {
  const root = node.getRoot();
  if (checked.has(root)) return;
  const file = fileOf(node);
  const deps = dependencies();
  const pkg = deps.packageOf(file, { all: true });
  const declaration = pkg?.declaration("drizzle-orm") ?? deps.declarations("drizzle-orm")[0];
  const skip = "pass drizzle({ checkVersion: false }) to read it anyway";
  if (!declaration) throw new Error(`${file}: no package.json declares drizzle-orm, so its version is unknown; ${skip}`);
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    // A bumped range not installed yet: the manifest is the intent.
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  if (version === null || Number(version.split(".")[0]) !== 1) {
    throw new Error(`${file}: this model reads Drizzle ORM 1.x, but ${declaration.package.manifest} declares drizzle-orm ${declaration.range}; ${skip}`);
  }
  checked.add(root);
}
