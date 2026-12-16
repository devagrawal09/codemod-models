// Next.js leaves a server dependency's require() of an external package where it is, so a package that
// loads an optional dependency inside try/catch (ssh2's cpu-features, a native addon that often doesn't
// build) only fails there, and carries on. Nitro turns every require() of an external into a static
// import at the top of the server chunk, so the same failure stops every page. This plugin, which
// vite.config puts before Nitro's, keeps the require() lazy for an external that can't be loaded on
// this machine: it fails at the call, where the caller's try/catch sees it, as under Next.js.
// Externals that load are left to Nitro. Written by the Next.js to TanStack Start codemod.
import { createRequire, isBuiltin } from "node:module";
import type { Plugin } from "vite";

const PREFIX = "\0next-to-start:unloadable-external:";
const NITRO_FACADE = "\0nitro-require-external:";

/** Why `id` can't be required from `importer`, or null when it loads. */
export function loadFailure(id: string, importer: string): string | null {
  try {
    createRequire(importer)(id);
    return null;
  } catch (error) {
    return String((error as Error)?.message ?? error).split("\n")[0] ?? "it failed to load";
  }
}

export function unloadableRequireExternals(): Plugin {
  const failures = new Map<string, string | null>();
  const warned = new Set<string>();
  return {
    name: "next-to-start:unloadable-require-externals",
    apply: "build",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.name !== "nitro" && environment.config.consumer === "server",
    resolveId: {
      order: "pre",
      async handler(id, importer, options) {
        if (!importer || options.kind !== "require-call" || isBuiltin(id) || !/^[\w@][^:]*$/.test(id)) return null;
        const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
        if (!resolved || !(resolved.external || resolved.id.startsWith(NITRO_FACADE))) return null;
        const key = `${importer}\0${id}`;
        const first = !failures.has(key);
        if (first) failures.set(key, loadFailure(id, importer));
        const why = failures.get(key);
        // Decided on this machine and baked into the build: say so, since a caller that catches the
        // error (as ssh2 does) would otherwise run without the package silently.
        if (why && first && !warned.has(id)) {
          warned.add(id);
          this.warn(`${id} (required by ${importer}) failed to load on this machine (${why}); this build's server throws when it's required. If it should load, install or build it here and build again.`);
        }
        return why ? `${PREFIX}${JSON.stringify({ id, why })}` : null;
      },
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null;
      return unloadableModule(JSON.parse(id.slice(PREFIX.length)) as { id: string; why: string });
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

/** A CommonJS module that throws when it is required, with why the package couldn't load at build time. */
export function unloadableModule({ id, why }: { id: string; why: string }): string {
  const message = `Cannot load ${id}: it failed to load when the server was built (${why}). Install or build it where the server runs.`;
  return `module.exports = {};\nthrow Object.assign(new Error(${JSON.stringify(message)}), { code: "MODULE_NOT_FOUND" });\n`;
}
