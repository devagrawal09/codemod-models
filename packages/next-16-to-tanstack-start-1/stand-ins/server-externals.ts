// Next.js leaves a server dependency's require() of an external package where it is: the package loads
// when that code runs, so one that loads an optional dependency inside try/catch (ssh2's cpu-features, a
// native addon that often doesn't build) carries on without it, and one that reads an env var at load
// reads it at runtime. Nitro turns every require() of an external into a static import at the top of the
// server chunk, so such a failure stops every page. This plugin, which vite.config puts before Nitro's,
// resolves a required external as a plain external first: Rolldown then keeps the require(), through
// createRequire(import.meta.url), where it was, and Nitro still traces the package into .output. Nothing
// is loaded at build time. Written by the Next.js to TanStack Start codemod.
import { existsSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import * as nodePath from "node:path";
import type { Plugin } from "vite";

const NITRO_FACADE = "\0nitro-require-external:";

export function lazyRequireExternals(): Plugin {
  return {
    name: "next-to-start:lazy-require-externals",
    apply: "build",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.name !== "nitro" && environment.config.consumer === "server",
    resolveId: {
      order: "pre",
      async handler(id, importer, options) {
        if (!importer || options.kind !== "require-call" || isBuiltin(id) || !/^[\w@][^:]*$/.test(id)) return null;
        const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
        if (!resolved || !(resolved.external || resolved.id.startsWith(NITRO_FACADE))) return null;
        return { id, external: true };
      },
    },
  };
}

/** The package.json of the package `file` belongs to: the nearest one with a name. */
function owningPackage(file: string): { name: string; optionalDependencies?: Record<string, string> } | null {
  for (let dir = nodePath.dirname(file); ; dir = nodePath.dirname(dir)) {
    const manifest = nodePath.join(dir, "package.json");
    if (existsSync(manifest)) {
      try {
        const json = JSON.parse(readFileSync(manifest, "utf8")) as { name?: string; optionalDependencies?: Record<string, string> };
        if (json.name) return { ...json, name: json.name };
      } catch {
        return null;
      }
    }
    if (nodePath.dirname(dir) === dir) return null;
  }
}

/**
 * For `vite dev`'s dependency optimizer (optimizeDeps.rolldownOptions.plugins). The optimizer bundles
 * whole dependencies, so a package's optional dependency that isn't usable here (ssh2's cpu-features,
 * whose native addon wasn't built) failed it and stopped the dev server; the package itself requires
 * it inside try/catch. A require() of a name the requiring package lists in its `optionalDependencies`
 * stays unbundled (a require() that fails at the call, which the package expects), and each one is
 * logged. Every other require(), a missing file included, is the optimizer's as before, so an ordinary
 * missing dependency still fails it, as Next.js dev reports it.
 */
export function optionalRequiresInDeps(log: (line: string) => void = (line) => console.warn(line)) {
  const logged = new Set<string>();
  return {
    name: "next-to-start:optional-requires-in-deps",
    async resolveId(id: string, importer: string | undefined, extra: { kind?: string } = {}) {
      if (!importer || extra.kind !== "require-call" || isBuiltin(id) || id.startsWith(".") || id.startsWith("\0")) return null;
      const name = id.startsWith("@") ? id.split("/").slice(0, 2).join("/") : (id.split("/")[0] ?? id);
      const owner = owningPackage(importer);
      if (!owner?.optionalDependencies?.[name]) return null;
      if (!logged.has(`${owner.name}>${id}`)) {
        logged.add(`${owner.name}>${id}`);
        log(`[next-to-start] vite dev: ${id} is an optional dependency of ${owner.name}; left unbundled, so it loads (or fails, as ${owner.name} allows) when required`);
      }
      return { id, external: true };
    },
  };
}
