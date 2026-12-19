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
import type { ESTree, Plugin } from "vite";

const NITRO_FACADE = "\0nitro-require-external:";

export function lazyRequireExternals(log: (line: string) => void = (line) => console.info(line)): Plugin[] {
  const required = new Map<string, RequiredExternal>();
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
  const native: Plugin = {
    // A locally bound createRequire is just an ordinary function to Rolldown's resolver,
    // so its calls never reach resolveId; Nitro bundles that loader but doesn't trace the
    // platform package. Observe the source module, without rewriting or running it.
    name: "next-to-start:node-native-optionals",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "nitro",
    transform(code, importer) {
      if (!nodePath.isAbsolute(importer) || !importer.split(nodePath.sep).includes("node_modules")
        || !/\.[cm]?js$/.test(importer) || !code.includes("createRequire")) return null;
      const ownerDir = packageDir(importer);
      if (!ownerDir || !ownerDir.split(nodePath.sep).includes("node_modules")) return null;
      const optional = readManifest(ownerDir)?.optionalDependencies;
      if (!optional) return null;
      let program: ESTree.Program;
      try {
        program = this.parse(code) as ESTree.Program;
      } catch {
        return null; // leave parse/transform diagnostics to the build
      }
      for (const [id, source] of nodeNativeOptionals(program, importer, ownerDir, optional)) {
        required.set(`${id}\0${importer}`, { id, importer, source });
      }
      return null;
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
  return [lazy, ship, native];
}

// A literal optional dependency, using a top-level const made by Node's actual
// createRequire(import.meta.url). Never evaluate the wrapper or invent a package
// from a dynamic selector; an absent platform package remains absent.
function nodeNativeOptionals(program: ESTree.Program, importer: string, ownerDir: string, optional: Record<string, string>): Map<string, string> {
  const matches = new Map<string, string>();
  const factories = new Set<string>();
  const loaders = new Map<string, ESTree.Node>();
  for (const stmt of program.body) {
    if (stmt.type !== "ImportDeclaration" || !["module", "node:module"].includes(String(stmt.source.value))) continue;
    for (const spec of stmt.specifiers) {
      if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier" && spec.imported.name === "createRequire") {
        factories.add(spec.local.name);
      }
    }
  }
  for (const stmt of program.body) {
    if (stmt.type !== "VariableDeclaration" || stmt.kind !== "const") continue;
    for (const { id, init } of stmt.declarations) {
      if (id.type !== "Identifier" || init?.type !== "CallExpression" ||
          init.callee.type !== "Identifier" || !factories.has(init.callee.name) ||
          init.arguments.length !== 1) continue;
      const [arg] = init.arguments;
      if (arg?.type === "MemberExpression" && !arg.computed &&
          arg.object.type === "MetaProperty" && arg.object.meta.name === "import" && arg.object.property.name === "meta" &&
          arg.property.type === "Identifier" && arg.property.name === "url") loaders.set(id.name, id);
    }
  }
  if (!loaders.size) return matches;
  const shadowed = new Set<string>();
  const candidates: { local: string; id: string }[] = [];
  // Do not infer reachability or shadow resolution. If the name is rebound
  // anywhere, leave it unproved rather than ship what a different call names.
  const binding = (node: ESTree.Node | null | undefined): void => {
    if (!node) return;
    switch (node.type) {
      case "Identifier":
        if (loaders.has(node.name) && loaders.get(node.name) !== node) shadowed.add(node.name);
        break;
      case "ObjectPattern":
        for (const prop of node.properties) {
          if (prop.type === "Property") binding(prop.value);
          else binding(prop.argument);
        }
        break;
      case "ArrayPattern":
        for (const element of node.elements) binding(element);
        break;
      case "AssignmentPattern": binding(node.left); break;
      case "RestElement": binding(node.argument); break;
    }
  };
  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const node of value) visit(node);
      return;
    }
    const node = value as ESTree.Node;
    switch (node.type) {
      case "VariableDeclarator": binding(node.id); break;
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression":
        if (node.type !== "ArrowFunctionExpression") binding(node.id);
        for (const param of node.params) binding(param);
        break;
      case "ClassDeclaration":
      case "ClassExpression": binding(node.id); break;
      case "CatchClause": binding(node.param); break;
      case "CallExpression":
        if (node.callee.type === "Identifier" && loaders.has(node.callee.name) &&
            node.arguments.length === 1 && node.arguments[0]?.type === "Literal") {
          const id = node.arguments[0].value;
          if (typeof id === "string" && /^(?:@[a-zA-Z0-9_-][\w.-]*\/)?[a-zA-Z0-9_-][\w.-]*$/.test(id) &&
              Object.hasOwn(optional, id)) candidates.push({ local: node.callee.name, id });
        }
        break;
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(program);
  const from = createRequire(importer);
  for (const { local, id } of candidates) {
    if (shadowed.has(local) || matches.has(id)) continue;
    try {
      const source = installedFrom(ownerDir, id);
      if (!source) continue; // never ship NODE_PATH or a Node global search result
      const entry = realpathSync(from.resolve(id));
      const relative = nodePath.relative(source, entry);
      if (entry.endsWith(".node") && relative && !nodePath.isAbsolute(relative) &&
          relative !== ".." && !relative.startsWith(`..${nodePath.sep}`)) matches.set(id, source);
    } catch {
      // Foreign platform packages and intentionally skipped optionals are absent.
    }
  }
  return matches;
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
type RequiredExternal = { id: string; importer: string; source?: string };

export function shipRequiredExternals(required: readonly RequiredExternal[], serverDir: string, log: (line: string) => void): void {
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
  for (const { id, importer, source } of required) {
    let dir = source;
    if (!dir) {
      try {
        dir = packageDir(realpathSync(createRequire(importer).resolve(id))) ?? undefined;
      } catch {
        continue; // not installed: the require() throws at the call, as it would have in Next.js
      }
    }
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
