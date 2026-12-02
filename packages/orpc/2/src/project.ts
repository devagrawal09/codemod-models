import { dependencies } from "codemod/deps";

/** The packages whose declared version says which oRPC major a package is on. */
export const CORE = ["@orpc/server", "@orpc/client", "@orpc/contract"] as const;
const MAJOR = 2;

export interface OrpcProject {
  /** The package directory, relative to the target (`.` for the root). */
  dir: string;
  /** The oRPC packages it declares. */
  packages: string[];
  /** The declared or installed version of its first core package. */
  version: string;
  major: number;
}

export interface ProjectOptions {
  /** `false` reads a package whatever major its manifest declares. */
  checkVersion?: boolean;
}

/** Every package in the target that declares an oRPC core package, deepest first. */
export function findOrpcProjects(options: ProjectOptions = {}): OrpcProject[] {
  const out: OrpcProject[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const declared = pkg.declarations().map((d) => d.name).filter((n) => n.startsWith("@orpc/"));
    const core = CORE.map((name) => pkg.declaration(name)).find((d) => d);
    if (!core) continue;
    const installed = core.installed()?.version;
    const version = installed && core.accepts(installed) !== false ? installed : (core.minVersion() ?? installed ?? "");
    const major = Number(version.split(".")[0]);
    if (options.checkVersion !== false && major !== MAJOR) {
      throw new Error(
        `${pkg.manifest}: ${core.name} ${version || "(no version)"} is major ${Number.isNaN(major) ? "unknown" : major}; orpc() reads oRPC ${MAJOR}. Pass { checkVersion: false } to read it anyway.`,
      );
    }
    out.push({ dir: pkg.dir, packages: declared.sort(), version, major: MAJOR });
  }
  return out.sort((a, b) => b.dir.length - a.dir.length);
}

export function contains(dir: string, path: string): boolean {
  return dir === "." || path === dir || path.startsWith(dir + "/");
}
