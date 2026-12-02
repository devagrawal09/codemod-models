import { dependencies } from "codemod/deps";

/** The Query 5 packages, one per UI library. */
export const ADAPTERS = {
  react: "@tanstack/react-query",
  solid: "@tanstack/solid-query",
  vue: "@tanstack/vue-query",
  svelte: "@tanstack/svelte-query",
  angular: "@tanstack/angular-query-experimental",
} as const;
export type Adapter = keyof typeof ADAPTERS;
export const CORE = "@tanstack/query-core";
/** Modules apps import Query from. */
export const QUERY_MODULES: ReadonlySet<string> = new Set([...Object.values(ADAPTERS), CORE]);
const MAJOR = 5;

export interface QueryProject {
  /** The package directory, relative to the target (`.` for the root). */
  dir: string;
  /** The UI library, or `core` for a package that uses only `@tanstack/query-core`. */
  adapter: Adapter | "core";
  /** The package new imports come from. */
  packageName: string;
  /** The declared or installed version. */
  version: string;
  major: number;
}

export interface ProjectOptions {
  /** `false` reads a package whatever major its manifest declares (a migration writing Query 5 code into files whose manifest still names another major). */
  checkVersion?: boolean;
}

/** Every package in the target that declares a Query 5 adapter or the core, deepest first. */
export function findQueryProjects(options: ProjectOptions = {}): QueryProject[] {
  const out: QueryProject[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const candidates: [Adapter | "core", string][] = [...(Object.entries(ADAPTERS) as [Adapter, string][]), ["core", CORE]];
    for (const [adapter, packageName] of candidates) {
      const decl = pkg.declaration(packageName);
      if (!decl) continue;
      const version = decl.installed()?.version ?? decl.minVersion() ?? "";
      const declared = Number(version.split(".")[0]);
      if (options.checkVersion !== false && declared !== MAJOR) {
        throw new Error(
          `${pkg.manifest}: ${packageName} ${version || "(no version)"} is major ${Number.isNaN(declared) ? "unknown" : declared}; tanstackQuery() reads TanStack Query ${MAJOR}. Pass { checkVersion: false } to read it anyway.`,
        );
      }
      out.push({ dir: pkg.dir, adapter, packageName, version, major: MAJOR });
      break;
    }
  }
  return out.sort((a, b) => b.dir.length - a.dir.length);
}

export function contains(dir: string, path: string): boolean {
  return dir === "." || path === dir || path.startsWith(dir + "/");
}
