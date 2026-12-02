import { dependencies } from "codemod/deps";
import type { SgNode, SgRoot } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

const CHECK_OFF = "pass solidRouter({ checkVersion: false }) to read it anyway";

interface Declared {
  /** The version the lockfile installs, else the lowest the range accepts. */
  version: string | null;
  range: string;
  manifest: string;
}

/**
 * The `@solidjs/router` declaration `node`'s file is under: the nearest
 * package.json that declares it, else any that does. The installed version
 * wins unless the range no longer accepts it (a bump not installed yet).
 */
function declaredOf(node: SgNode): Declared | null {
  const deps = dependencies();
  const declaration = deps.packageOf(fileOf(node), { all: true })?.declaration("@solidjs/router") ?? deps.declarations("@solidjs/router")[0];
  if (!declaration) return null;
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    if (installed && declaration.accepts(installed) !== false) version = installed;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  return { version, range: declaration.range, manifest: declaration.package.manifest };
}

/** Whether `version` is the major this model reads. */
function isMajor2(version: string | null): boolean {
  return Number((version ?? "").split(".")[0]) === 2;
}

const verdicts = new WeakMap<SgRoot, string | null>();

/** Why this model can't read `node`'s file, or null when it can. */
export function versionProblem(node: SgNode): string | null {
  const root = node.getRoot();
  if (verdicts.has(root)) return verdicts.get(root)!;
  const file = fileOf(node);
  const declared = declaredOf(node);
  const problem = !declared
    ? `${file}: no package.json declares @solidjs/router, so its version is unknown; ${CHECK_OFF}`
    : isMajor2(declared.version)
      ? null
      : `${file}: @solidjs/router ${declared.range} (${declared.manifest}) is not 2.x, the API this model reads; ${CHECK_OFF}`;
  verdicts.set(root, problem);
  return problem;
}
