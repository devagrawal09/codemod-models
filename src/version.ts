import { dependencies } from "codemod/deps";
import type { SgNode } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

export type Major = 1 | 2;
export const MAJORS: readonly Major[] = [1, 2];

/**
 * The Solid major `node`'s file is written for: the version the lockfile
 * installs for the nearest package.json that declares `solid-js`, else the
 * lowest version its range accepts.
 *
 * @throws when no package.json declares solid-js, or the major is not 1 or 2.
 */
export function detectMajor(node: SgNode): Major {
  const file = fileOf(node);
  const deps = dependencies();
  let pkg = deps.packageOf(file, { all: true });
  let declaration = pkg?.declaration("solid-js");
  // A package without solid-js inherits the repository's (hoisted) declaration.
  if (!declaration) declaration = deps.declarations("solid-js")[0];
  if (!declaration) {
    throw new Error(
      `${file}: no package.json declares solid-js, so the Solid major is unknown; pass solid({ version: 1 }) or solid({ version: 2 })`,
    );
  }
  let version: string | null = null;
  try {
    version = declaration.installed()?.version ?? null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  const major = Number(version?.split(".")[0]);
  if (major !== 1 && major !== 2) {
    throw new Error(
      `${declaration.package.manifest}: solid-js ${declaration.range} is not Solid 1 or 2; pass solid({ version }) to read it as one`,
    );
  }
  return major;
}
