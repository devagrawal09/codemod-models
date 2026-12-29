import { files } from "codemod/files";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { PLUGIN_FILES, PLUGIN_RUNTIME_LOADERS } from "./fingerprint.ts";

/** True only for the direct, readable, unmodified npm 4.14.9 plugin installation.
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
    if (pkg.name !== "next-intl" || pkg.version !== "4.14.9" || pkg.type !== "module") return false;
    const expected = { import: { types: "./dist/types/plugin.d.ts", development: "./dist/esm/development/plugin.js", default: "./dist/esm/production/plugin.js" }, require: { types: "./plugin.d.cts", default: "./dist/cjs/development/plugin.cjs" }, default: "./dist/esm/production/plugin.js" };
    if (JSON.stringify(pkg.exports?.["./plugin"]) !== JSON.stringify(expected)) return false;
    const dirs = new Set<string>();
    for (const [path, digest] of Object.entries(PLUGIN_FILES)) {
      const parts = path.split("/"); parts.pop();
      while (parts.length) { dirs.add(parts.join("/")); parts.pop(); }
      if (bytesToHex(sha256(utf8ToBytes(files.read(`${base}/${path}`)))) !== digest) return false;
    }
    for (const path of ["", ...dirs]) {
      const location = path ? `${base}/${path}` : base;
      // An inner package scope can change how an ESM file is interpreted.
      if (path && files.exists(`${location}/package.json`)) return false;
      // The stock loaders must resolve from the app's ordinary npm install,
      // not from an extra nested dependency tree in the plugin.
      for (const loader of PLUGIN_RUNTIME_LOADERS)
        if (files.exists(`${location}/node_modules/${loader}`)) return false;
    }
    for (const loader of PLUGIN_RUNTIME_LOADERS) {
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
