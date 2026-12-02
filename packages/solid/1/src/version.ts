import { dependencies } from "codemod/deps";
import type { SgNode } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

/** The major this model reads and writes. */
export const MAJOR = 1;

/** The nearest declaration of solid-js for `node`'s file, and the version it stands for. */
export interface SolidDeclaration {
  /** The package.json that declares it. */
  manifest: string;
  /** The declared range: `^1.0.0`. */
  range: string;
  /** The installed version, else the range's lowest. */
  version: string | null;
  major: number | null;
}

/**
 * The solid-js declaration `node`'s file is written against: the nearest
 * package.json that declares it, else the repository's (hoisted) one. The
 * version is the lockfile's when the range still accepts it, else the
 * range's lowest version. Null when no package.json declares solid-js.
 */
export function declarationOf(node: SgNode): SolidDeclaration | null {
  const deps = dependencies();
  const declaration = deps.packageOf(fileOf(node), { all: true })?.declaration("solid-js") ?? deps.declarations("solid-js")[0];
  if (!declaration) return null;
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    if (installed && declaration.accepts(installed) !== false) version = installed;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  const major = Number(version?.split(".")[0]);
  return { manifest: declaration.package.manifest, range: declaration.range, version, major: Number.isInteger(major) ? major : null };
}

/**
 * A check that throws when `node`'s file isn't declared as Solid 1, naming the
 * file and the declared range. Each file is checked once.
 */
export function versionCheck(): (node: SgNode) => void {
  const checked = new Set<string>();
  return (node) => {
    const file = fileOf(node);
    if (checked.has(file)) return;
    const declaration = declarationOf(node);
    if (!declaration) {
      throw new Error(
        `${file}: no package.json declares solid-js, so it can't be read as Solid 1; pass solid({ checkVersion: false }) to read it anyway`,
      );
    }
    if (declaration.major !== MAJOR) {
      throw new Error(
        `${file}: ${declaration.manifest} declares solid-js ${declaration.range}, not Solid 1; pass solid({ checkVersion: false }) to read it anyway`,
      );
    }
    checked.add(file);
  };
}
