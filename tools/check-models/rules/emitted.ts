/**
 * Emitted files: sources a model copies into the app it migrates (stand-ins,
 * templates), not model code. They are exempt from no-non-tsdoc-comments and
 * no-helper-files.
 *
 * A package marks them in `codemod-models-check.json` at its root:
 *
 * ```json
 * { "emitted": ["stand-ins/**", "src/next-compat/stand-ins.ts"] }
 * ```
 *
 * Globs are relative to the package: `**` crosses directories, `*` and `?`
 * stay inside one. `DEFAULT_EMITTED` covers packages that have no such file
 * yet; a package's own file replaces its default.
 */

/** The per-package config file. */
export const CONFIG_FILE = "codemod-models-check.json";

/** Emitted globs for packages that do not list their own. */
export const DEFAULT_EMITTED: Readonly<Record<string, readonly string[]>> = {
  "packages/tanstack-start/1": ["stand-ins/**", "src/next-compat/stand-ins.ts"],
};

/** A glob as a regular expression over a package-relative path. */
export function globToRegExp(glob: string): RegExp {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      out += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/** Whether a target-relative path is emitted, given each package's globs. */
export function isEmitted(path: string, emitted: Readonly<Record<string, readonly string[]>>): boolean {
  const pkg = path.split("/").slice(0, 3).join("/");
  const globs = emitted[pkg];
  if (!globs) return false;
  const inner = path.slice(pkg.length + 1);
  return globs.some((glob) => globToRegExp(glob).test(inner));
}
