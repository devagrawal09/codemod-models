import { dependencies } from "codemod/deps";

const MAJOR = 1;
export const PACKAGE = "better-auth";

export interface AuthProject {
  /** The package directory, relative to the target (`.` for the root). */
  dir: string;
  /** The installed version (lockfile), else the lowest the range accepts. */
  version: string;
  major: number;
  /** The minor, for helpers that depend on where 1.x moved things (`[1, 7]`). */
  minor: number;
}

export interface ProjectOptions {
  /** `false` reads a package whatever major its manifest declares. */
  checkVersion?: boolean;
}

/** Every package in the target that declares `better-auth`, deepest first. */
export function findAuthProjects(options: ProjectOptions = {}): AuthProject[] {
  const out: AuthProject[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const decl = pkg.declaration(PACKAGE);
    if (!decl) continue;
    const installed = decl.installed()?.version;
    const version = (installed && decl.accepts(installed) !== false ? installed : decl.minVersion()) ?? "";
    const [major, minor] = version.split(".").map(Number);
    if (options.checkVersion !== false && major !== MAJOR) {
      throw new Error(
        `${pkg.manifest}: better-auth ${version || decl.range} is major ${Number.isNaN(major) || major === undefined ? "unknown" : major}; betterAuth() reads Better Auth ${MAJOR}. Pass { checkVersion: false } to read it anyway.`,
      );
    }
    out.push({ dir: pkg.dir, version, major: major ?? MAJOR, minor: minor ?? 0 });
  }
  return out.sort((a, b) => b.dir.length - a.dir.length);
}

export function contains(dir: string, path: string): boolean {
  return dir === "." || path === dir || path.startsWith(dir + "/");
}
