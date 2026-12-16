// Next.js leaves a server dependency's require() of an external package where it is: the package loads
// when that code runs, so one that loads an optional dependency inside try/catch (ssh2's cpu-features, a
// native addon that often doesn't build) carries on without it, and one that reads an env var at load
// reads it at runtime. Nitro turns every require() of an external into a static import at the top of the
// server chunk, so such a failure stops every page. This plugin, which vite.config puts before Nitro's,
// resolves a required external as a plain external first: Rolldown then keeps the require(), through
// createRequire(import.meta.url), where it was, and Nitro still traces the package into .output. Nothing
// is loaded at build time. Written by the Next.js to TanStack Start codemod.
import { isBuiltin } from "node:module";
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

const UNRESOLVED = "\0next-to-start:unresolved-require:";

/**
 * For `vite dev`'s dependency optimizer (optimizeDeps.rolldownOptions.plugins): it bundles whole
 * dependencies, so a require() inside try/catch of a file that isn't there (cpu-features' unbuilt
 * addon, under ssh2) fails the optimizer and stops the dev server. Such a require() throws when it
 * runs instead, inside the caller's try/catch.
 */
export function unresolvedRequiresInDeps() {
  return {
    name: "next-to-start:unresolved-requires-in-deps",
    async resolveId(
      this: { resolve(id: string, importer?: string, options?: object): Promise<{ id: string } | null> },
      id: string,
      importer: string | undefined,
      extra: { kind?: string } = {},
    ) {
      if (!importer || extra.kind !== "require-call" || isBuiltin(id) || id.startsWith("\0")) return null;
      const resolved = await this.resolve(id, importer, { ...extra, skipSelf: true }).catch(() => null);
      return resolved ? null : `${UNRESOLVED}${JSON.stringify({ id, why: `not found from ${importer}` })}`;
    },
    load(id: string) {
      if (!id.startsWith(UNRESOLVED)) return null;
      return unloadableModule(JSON.parse(id.slice(UNRESOLVED.length)) as { id: string; why: string });
    },
  };
}

/** A CommonJS module that throws when it is required. */
export function unloadableModule({ id, why }: { id: string; why: string }): string {
  const message = `Cannot load ${id}: ${why}.`;
  return `module.exports = {};\nthrow Object.assign(new Error(${JSON.stringify(message)}), { code: "MODULE_NOT_FOUND" });\n`;
}
