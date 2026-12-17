// Next.js leaves a server dependency's require() of an external package where it is: the package loads
// when that code runs, so one that loads an optional dependency inside try/catch (ssh2's cpu-features, a
// native addon that often doesn't build) carries on without it, and one that reads an env var at load
// reads it at runtime. Nitro turns every require() of an external into a static import at the top of the
// server chunk, so such a failure stops every page. This plugin, which vite.config puts before Nitro's,
// resolves a required external as a plain external first: Rolldown then keeps the require(), through
// createRequire(import.meta.url), where it was. Nothing is loaded at build time. Nitro doesn't trace
// those require() targets, so once the server is written the second plugin copies each one into
// .output/server/node_modules: the entry Node's require() resolves from the requiring file (a dual
// package's CommonJS entry) in its whole package, with the packages it depends on. A package that
// doesn't resolve (an optional dependency that isn't installed) stays absent and its require() throws
// at the call, as the caller expects. Written by the Next.js to TanStack Start codemod.
import { cpSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import * as nodePath from "node:path";
import type { Plugin } from "vite";

const NITRO_FACADE = "\0nitro-require-external:";

export function lazyRequireExternals(log: (line: string) => void = (line) => console.info(line)): Plugin[] {
  const required = new Map<string, { id: string; importer: string }>();
  const lazy: Plugin = {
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
        if (nodePath.isAbsolute(importer)) required.set(`${id}\0${importer}`, { id, importer });
        return { id, external: true };
      },
    },
  };
  const ship: Plugin = {
    name: "next-to-start:ship-required-externals",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "nitro",
    writeBundle: {
      order: "post",
      handler(output) {
        if (output.dir) shipRequiredExternals([...required.values()], output.dir, log);
      },
    },
  };
  return [lazy, ship];
}

type Manifest = { name?: string; version?: string; dependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; peerDependencies?: Record<string, string> };

function readManifest(dir: string): Manifest | null {
  try {
    return JSON.parse(readFileSync(nodePath.join(dir, "package.json"), "utf8")) as Manifest;
  } catch {
    return null;
  }
}

/** The directory of the package `file` belongs to: the nearest package.json with a name. */
function packageDir(file: string): string | null {
  for (let dir = nodePath.dirname(file); ; dir = nodePath.dirname(dir)) {
    if (readManifest(dir)?.name) return dir;
    if (nodePath.dirname(dir) === dir) return null;
  }
}

/** Where `name` is installed for code in `from`, as Node's lookup walks node_modules upward. */
function installedFrom(from: string, name: string): string | null {
  for (let dir = from; ; dir = nodePath.dirname(dir)) {
    const candidate = nodePath.join(dir, "node_modules", name);
    if (existsSync(nodePath.join(candidate, "package.json"))) return realpathSync(candidate);
    if (nodePath.dirname(dir) === dir) return null;
  }
}

/**
 * Copies each required external's package, and the packages it depends on, into `serverDir`/node_modules,
 * beside what Nitro traced. Files Nitro already wrote are kept; a dependency whose version differs from
 * the one already at the top goes under its dependent's node_modules, where Node looks first.
 */
export function shipRequiredExternals(required: readonly { id: string; importer: string }[], serverDir: string, log: (line: string) => void): void {
  const top = nodePath.join(serverDir, "node_modules");
  const placed = new Map<string, string>();
  /**
   * Copies the package at `source` to `node_modules/<name>`: `name` is the name its dependent requires it
   * by (an npm alias, `"my-alias": "npm:real-pkg@1"`, keeps its alias).
   */
  const copy = (source: string, name: string, parentTarget: string | null, quiet: boolean, requiredBy: string): string | null => {
    const manifest = readManifest(source);
    if (!manifest?.name) return null;
    const key = `${source}\0${name}\0${parentTarget ?? ""}`;
    const done = placed.get(key);
    if (done) return done;
    let target = nodePath.join(top, name);
    const there = readManifest(target);
    if (there && (there.name !== manifest.name || there.version !== manifest.version)) {
      // The code that require()s it resolves the top-level copy: it would load the wrong package.
      if (!parentTarget)
        throw new Error(
          `[next-to-start] ${requiredBy} requires ${name} (${manifest.name}@${manifest.version} here), but .output/server/node_modules/${name} is already ${there.name}@${there.version} for other server code, and one node_modules can't hold both at that name. Make both resolve to one version (a pnpm override, or the same range in both dependents), or bundle it (remove it from serverExternalPackages), then build again.`,
        );
      target = nodePath.join(parentTarget, "node_modules", name);
    }
    placed.set(key, target);
    cpSync(source, target, {
      recursive: true,
      force: false,
      errorOnExist: false,
      dereference: true,
      filter: (path) => !nodePath.relative(source, path).split(nodePath.sep).includes("node_modules"),
    });
    if (!quiet) log(`[next-to-start] shipped ${name}${name === manifest.name ? "" : ` (${manifest.name})`}@${manifest.version} into .output for a runtime require()`);
    for (const dependency of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies })) {
      const installed = installedFrom(source, dependency);
      if (installed) copy(installed, dependency, target, true, `${manifest.name}@${manifest.version}`);
    }
    return target;
  };
  for (const { id, importer } of required) {
    let entry: string;
    try {
      entry = realpathSync(createRequire(importer).resolve(id));
    } catch {
      continue; // not installed: the require() throws at the call, as it would have in Next.js
    }
    const dir = packageDir(entry);
    const name = id.startsWith("@") ? id.split("/").slice(0, 2).join("/") : (id.split("/")[0] ?? id);
    if (dir) copy(dir, name, null, false, nodePath.relative(process.cwd(), importer));
  }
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
