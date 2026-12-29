import { files } from "codemod/files";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { PLUGIN_AUXILIARY, PLUGIN_PATH_GROUPS, PLUGIN_RELEASES } from "./releases.generated.ts";

function hash(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

function hasNestedResolution(location: string, dependency: string): boolean {
  const candidate = `${location}/node_modules/${dependency}`;
  return ["", ".js", ".json", ".node"].some(suffix => files.exists(candidate + suffix));
}

function verifyScope(base: string, paths: readonly string[], expected: string, dependencies: readonly string[]): boolean {
  const dirs = new Set([""]);
  const hashes: string[] = [];
  for (const path of paths) {
    const parts = path.split("/");
    parts.pop();
    while (parts.length) { dirs.add(parts.join("/")); parts.pop(); }
    hashes.push(`${path}\t${hash(files.read(`${base}/${path}`))}\n`);
  }
  if (hash(hashes.join("")) !== expected) return false;
  for (const path of dirs) {
    const location = path ? `${base}/${path}` : base;
    // An inner package scope can change how an ESM file is interpreted.
    if (path && files.exists(`${location}/package.json`)) return false;
    // Do not resolve imports or require against a second package under the plugin.
    if (dependencies.some(dep => hasNestedResolution(location, dep))) return false;
  }
  return true;
}

/** True only for a direct, readable, unmodified proved npm 4.x plugin installation.
 * This says nothing about the plugin's runtime integration, only that the string
 * request-config overload preserves an ordinary config's pageExtensions. */
export function stringPluginPreservesPageExtensions(dir: string): boolean {
  const root = dir === "." || dir === "" ? "" : `${dir}/`;
  const modules = `${root}node_modules`;
  const base = `${modules}/next-intl`;
  try {
    // An ESM config in a package of this name can resolve an export of its
    // own package rather than the installed dependency.
    const owner = JSON.parse(files.read(`${root}package.json`));
    if (!owner || typeof owner !== "object" || Array.isArray(owner) || owner.name === "next-intl") return false;
    const pkg = JSON.parse(files.read(`${base}/package.json`));
    if (pkg.name !== "next-intl" || pkg.type !== "module" || typeof pkg.version !== "string" ||
      !Object.hasOwn(PLUGIN_RELEASES, pkg.version)) return false;
    const [group, digest, dependencies, loaders, auxiliary, newTypes] = PLUGIN_RELEASES[pkg.version]!;
    const expected = {
      import: {
        types: newTypes ? "./dist/esm/production/plugin.d.ts" : "./dist/types/plugin.d.ts",
        development: "./dist/esm/development/plugin.js",
        default: "./dist/esm/production/plugin.js",
      },
      require: { types: "./plugin.d.cts", default: "./dist/cjs/development/plugin.cjs" },
      default: "./dist/esm/production/plugin.js",
    };
    if (JSON.stringify(pkg.exports?.["./plugin"]) !== JSON.stringify(expected)) return false;
    if (!verifyScope(base, PLUGIN_PATH_GROUPS[group]!, digest, dependencies)) return false;
    if (auxiliary) for (const proof of PLUGIN_AUXILIARY) {
      const sibling = `${modules}/${proof.name}`;
      const installed = JSON.parse(files.read(`${sibling}/package.json`));
      if (installed.name !== proof.name || installed.version !== proof.version || installed.type !== "module" ||
        JSON.stringify(installed.exports) !== JSON.stringify(proof.exports)) return false;
      // The containing @eloqnt scope is another possible Node lookup location.
      if (proof.dependencies.some(dep => hasNestedResolution(`${modules}/@eloqnt`, dep))) return false;
      if (!verifyScope(sibling, proof.files, proof.digest, proof.dependencies)) return false;
    }
    for (const loader of loaders) {
      const installed = JSON.parse(files.read(`${modules}/${loader}/package.json`));
      if (installed.name !== loader || typeof installed.version !== "string") return false;
      if (!(loader === "@swc/core" ? /^1\.16\.\d+$/ : /^2\.(?:4\.[1-9]\d*|(?:[5-9]|\d{2,})\.\d+)$/).test(installed.version))
        return false;
      if (!["index.js", "./index.js"].includes(installed.main) || "exports" in installed) return false;
      if (!files.read(`${modules}/${loader}/index.js`)) return false;
    }
    return true;
  } catch { return false; }
}
