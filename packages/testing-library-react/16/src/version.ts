// Which @testing-library/react a file's project declares, with its companions.

import { dependencies, semver } from "codemod/deps";
import { DOM, JEST_DOM, REACT, USER_EVENT } from "./bindings.ts";

export const MAJOR = 16;

export interface Project {
  /** The project's directory, relative to the target ("." for the root). */
  dir: string;
  /** The package.json declaring `@testing-library/react`. */
  manifest: string | null;
  /** The lockfile's installed version, else the declared range's lowest; null when nothing declares it. */
  version: string | null;
  /** The declared ranges of `@testing-library/dom` (a required peer since 16), `user-event` and `jest-dom`; null when undeclared. */
  dom: string | null;
  userEvent: string | null;
  jestDom: string | null;
}

type Pkg = ReturnType<ReturnType<typeof dependencies>["packages"]>[number];

function versionOf(pkg: Pkg): string | null | undefined {
  const decl = pkg.declaration(REACT);
  if (!decl) return undefined;
  let installed: string | null = null;
  try {
    installed = decl.installed()?.version ?? null;
    if (installed && decl.accepts(installed) === false) installed = null;
  } catch {
    installed = null;
  }
  return installed ?? decl.minVersion();
}

function project(pkg: Pkg | null, dir: string, version: string | null): Project {
  return {
    dir,
    manifest: pkg?.manifest ?? null,
    version,
    dom: pkg?.declaration(DOM)?.range ?? null,
    userEvent: pkg?.declaration(USER_EVENT)?.range ?? null,
    jestDom: pkg?.declaration(JEST_DOM)?.range ?? null,
  };
}

/** Packages declaring @testing-library/react 16 (any major with `check` off). */
export function findProjects(check: boolean): Project[] {
  const out: Project[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const version = versionOf(pkg);
    if (version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR)) continue;
    out.push(project(pkg, pkg.dir, version));
  }
  return out;
}

export function ancestors(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  const out: string[] = [];
  for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join("/"));
  out.push(".");
  return out;
}

/**
 * The project of `file`: the nearest package at or above it declaring
 * `@testing-library/react`. Throws when it declares another major, or when
 * nothing declares it, while `check` is on.
 */
export function projectOf(file: string, check: boolean): Project {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(file)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (!pkg || version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR))
      throw new Error(
        `testing-library-react: ${file}: ${pkg.manifest} declares ${REACT} ${pkg.declaration(REACT)!.range}, not 16; pass testingLibrary({ checkVersion: false }) to read it anyway`,
      );
    return project(pkg, dir, version);
  }
  if (check) throw new Error(`testing-library-react: nothing at or above ${file} declares ${REACT}; pass testingLibrary({ checkVersion: false }) to read it anyway`);
  const dir = ancestors(file).find((d) => packages.some((p) => p.dir === d)) ?? ".";
  return project(packages.find((p) => p.dir === dir) ?? null, dir, null);
}
