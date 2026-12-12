// Which Enzyme a file's project declares, and its adapter.

import { dependencies, semver } from "codemod/deps";

export const MAJOR = 3;

/** Adapter packages: `enzyme-adapter-react-16`, `@wojtekmaj/enzyme-adapter-react-17`, `@cfaester/enzyme-adapter-react-18`. */
export const ADAPTER_PACKAGE = /^(?:@[\w.-]+\/)?enzyme-adapter-[\w.-]+$/;

/** Packages that go with Enzyme: its types and the snapshot serializer. */
export const COMPANION_PACKAGES = ["@types/enzyme", "enzyme-to-json"];

export interface Adapter {
  /** The adapter package: `enzyme-adapter-react-16`. */
  name: string;
  range: string;
  /** The renderer major the adapter targets, from its name (`16` in `enzyme-adapter-react-16`); null when the name doesn't say. */
  rendererMajor: number | null;
}

export interface Project {
  /** The project's directory, relative to the target ("." for the root). */
  dir: string;
  /** The package.json declaring `enzyme`. */
  manifest: string | null;
  /** The lockfile's installed version, else the declared range's lowest; null when nothing declares enzyme. */
  version: string | null;
  /** The adapter packages the package.json declares. */
  adapters: Adapter[];
  /** The companion packages it declares (`@types/enzyme`, `enzyme-to-json`). */
  companions: string[];
}

type Pkg = ReturnType<ReturnType<typeof dependencies>["packages"]>[number];

function versionOf(pkg: Pkg): string | null | undefined {
  const decl = pkg.declaration("enzyme");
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

/** The renderer major in an adapter's name: `16` in `enzyme-adapter-react-16`, `15.4` reads as 15. */
export function rendererMajorOf(name: string): number | null {
  const m = /-(\d+)(?:\.\d+)?$/.exec(name);
  return m ? Number(m[1]) : null;
}

function project(pkg: Pkg | null, dir: string, version: string | null): Project {
  const declarations = pkg?.declarations() ?? [];
  return {
    dir,
    manifest: pkg?.manifest ?? null,
    version,
    adapters: declarations.filter((d) => ADAPTER_PACKAGE.test(d.name)).map((d) => ({ name: d.name, range: d.range, rendererMajor: rendererMajorOf(d.name) })),
    companions: declarations.filter((d) => COMPANION_PACKAGES.includes(d.name)).map((d) => d.name),
  };
}

/** Packages declaring Enzyme 3 (any major with `check` off). */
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
 * `enzyme`. Throws when it declares another major, or when nothing declares
 * Enzyme, while `check` is on.
 */
export function projectOf(file: string, check: boolean): Project {
  const packages = dependencies().packages({ all: true });
  for (const dir of ancestors(file)) {
    const pkg = packages.find((p) => p.dir === dir);
    const version = pkg ? versionOf(pkg) : undefined;
    if (!pkg || version === undefined) continue;
    if (check && (!version || semver.major(version) !== MAJOR))
      throw new Error(`enzyme: ${file}: ${pkg.manifest} declares enzyme ${pkg.declaration("enzyme")!.range}, not Enzyme 3; pass enzyme({ checkVersion: false }) to read it anyway`);
    return project(pkg, dir, version);
  }
  if (check) throw new Error(`enzyme: nothing at or above ${file} declares enzyme; pass enzyme({ checkVersion: false }) to read it anyway`);
  const dir = ancestors(file).find((d) => packages.some((p) => p.dir === d)) ?? ".";
  return project(packages.find((p) => p.dir === dir) ?? null, dir, null);
}
