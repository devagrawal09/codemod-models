import { dependencies } from "codemod/deps";
import type { SgNode } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

/** The Zustand major a file is written for: the current (5) or the previous (4). */
export type Major = 4 | 5;

/**
 * The Zustand major `node`'s file is written for, from the version the
 * lockfile installs for the nearest package.json that declares `zustand`, else
 * the lowest version its range accepts.
 *
 * @throws when no package.json declares zustand, or for a major other than 4 or 5.
 */
export function detectMajor(node: SgNode): Major {
  const file = fileOf(node);
  const deps = dependencies();
  const pkg = deps.packageOf(file, { all: true });
  const declaration = pkg?.declaration("zustand") ?? deps.declarations("zustand")[0];
  if (!declaration) {
    throw new Error(`${file}: no package.json declares zustand, so its version is unknown; pass zustand({ version: 4 }) or zustand({ version: 5 })`);
  }
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    // A bumped range not installed yet: the manifest is the intent.
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  const major = Number((version ?? "").split(".")[0]);
  if (major === 4 || major === 5) return major;
  throw new Error(`${declaration.package.manifest}: zustand ${declaration.range} is neither 4 nor 5; pass zustand({ version }) to read it as one`);
}
