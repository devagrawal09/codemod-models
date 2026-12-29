import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { digest, entries, inspectPlugin, pluginExport } from "./inspect-plugin.mjs";

const registry = "https://registry.npmjs.org";
// Inventory and transitive dependency cutoff. Updating it is a new proof run.
const before = "2026-12-29T00:00:00Z";
const seed = "4.14.9";
const seedTypes = "./dist/types/plugin.d.ts";
const latestTypes = "./dist/esm/production/plugin.d.ts";
const repository = fileURLToPath(new URL("../../../../", import.meta.url));
const generated = fileURLToPath(new URL("../src/releases.generated.ts", import.meta.url));
const workflow = fileURLToPath(new URL("./probe-plugin.mjs", import.meta.url));
const validVersion = /^4\.\d+\.\d+(?:-[\w.-]+)?$/;
const allowedKeys = new Set(["env", "experimental", "turbopack", "webpack"]);
const loaders = ["@parcel/watcher", "@swc/core"];
const auxiliary = {
  "@eloqnt/extractor": ["./_internal"],
  "@eloqnt/messages": ["./_internal", "./_internal-codec"],
};
const trustedExternal = {
  "next/package.json": "require",
  "use-intl/format-message/format-only": "resolve",
  "next-intl-swc-plugin-extractor": "resolve",
  "@eloqnt/swc-plugin-extractor": "resolve",
};
const packageName = id => id.split("/").slice(0, id.startsWith("@") ? 2 : 1).join("/");
const modes = Object.keys(entries);
const [command, directory] = process.argv.slice(2);
if (!["--survey", "--write", "--check"].includes(command) || !directory)
  throw new Error("Usage: node scripts/generate-release-proofs.mjs --survey|--write|--check .scratch/intl-release-proofs");
if (!/^24\./.test(process.versions.node)) throw new Error("Run this proof with Node 24");
const work = resolve(directory);
const scratch = relative(repository, work).split("/");
if (scratch[0] !== ".scratch" || scratch.length < 2)
  throw new Error("Use a dedicated disposable directory under the repository's .scratch/");
mkdirSync(work, { recursive: true });

const response = await fetch(`${registry}/next-intl`, { signal: AbortSignal.timeout(60_000) });
if (!response.ok) throw new Error(`npm registry returned HTTP ${response.status}`);
const meta = await response.json();
const versions = Object.keys(meta.versions)
  .filter(version => validVersion.test(version) && Date.parse(meta.time[version]) <= Date.parse(before))
  .sort((a, b) => {
    const [majorA, minorA, patchA] = a.split(/[.-]/).map(Number);
    const [majorB, minorB, patchB] = b.split(/[.-]/).map(Number);
    return majorA - majorB || minorA - minorB || patchA - patchB ||
      (a.includes("-") !== b.includes("-") ? a.includes("-") ? -1 : 1 : a < b ? -1 : a > b ? 1 : 0);
  });
assert(versions.includes(seed), "missing baseline release");
const manifest = {
  name: "synthetic-release-probe",
  private: true,
  dependencies: {
    next: "16.4.6",
    "@swc/core": "1.16.32",
    "@parcel/watcher": "2.6.0",
    ...Object.fromEntries(versions.map(v => [`intl-${v}`, `npm:next-intl@${v}`])),
  },
};
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const fileSetDigest = files => digest(Object.entries(files).map(([path, hash]) => `${path}\t${hash}\n`).join(""));
function sourceDirectories(files) {
  const dirs = new Set([""]);
  for (const path of Object.keys(files)) {
    for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) dirs.add(dir);
  }
  return [...dirs];
}
writeFileSync(join(work, "package.json"), json(manifest));
execFileSync("npm", ["install", "--ignore-scripts", "--legacy-peer-deps", "--no-audit", "--no-fund",
  `--before=${before}`, `--registry=${registry}`], { cwd: work, stdio: ["ignore", 2, 2], timeout: 240_000 });
const npmLock = JSON.parse(readFileSync(join(work, "package-lock.json"), "utf8"));
const modules = join(work, "node_modules");
const active = join(modules, "next-intl");
assert(!existsSync(active), "existing next-intl install in the proof project");
for (const [path, data] of [
  ["configuration/request.ts", "export default {};\n"],
  ["src/i18n/request.ts", "export default {};\n"],
  ["messages/en.json", '{"sample":"Hello"}\n'],
  ["probe.mjs", readFileSync(workflow)],
]) {
  mkdirSync(dirname(join(work, path)), { recursive: true });
  writeFileSync(join(work, path), data);
}

function run(mode, nodeEnv) {
  const args = mode === "development" ? ["--conditions=development"] : [];
  const env = { ...process.env, NODE_ENV: nodeEnv, NODE_OPTIONS: "", NODE_PATH: "" };
  return JSON.parse(execFileSync(process.execPath, [...args, "probe.mjs", mode], {
    cwd: work, env, timeout: 15_000, stdio: "pipe", encoding: "utf8",
  }));
}

const runtimeCases = ["empty", "plain", "legacyTurbo", "syncResult", "asyncResult"];
function runtimeFailure(mode, result) {
  if (result.loadError) return `${mode} load failed`;
  if (relative(active, result.entry) !== entries[mode]) return `${mode} resolved a different entry`;
  for (const bundler of ["turbo", "webpack"]) {
    for (const shape of runtimeCases) {
      const seen = result.observations[`${bundler}/literal/${shape}`];
      if (!seen || seen.error) return `${mode} ${bundler}/${shape} failed`;
      if (seen.returnType !== "object" || seen.extensions !== (shape === "empty" ? "absent" : "same") ||
        !seen.authoredPlainKeysIntact || seen.changed.some(key => !allowedKeys.has(key))) {
        return `${mode} ${bundler}/${shape} altered an unproved config key`;
      }
      if (bundler === "turbo" && seen.requestAlias !== "./configuration/request.ts" ||
          bundler === "webpack" && (!seen.webpack?.request || !seen.webpack.retainsAlias ||
            seen.webpack.retainsAuthoredHook !== (shape !== "empty"))) {
        return `${mode} ${bundler}/${shape} did not retain the request/webpack aliases or authored hook`;
      }
    }
  }
}

function inspectScope(root, inspection, resolvedSiblings) {
  const shadowing = [];
  for (const dir of sourceDirectories(inspection.files)) {
    if (dir && existsSync(join(root, dir, "package.json"))) shadowing.push(`nested package scope ${dir}`);
    for (const dep of resolvedSiblings) {
      const candidate = join(root, dir, "node_modules", dep);
      try {
        lstatSync(candidate);
        shadowing.push(`nested ${dep} at ${dir || "."}`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }
  return shadowing;
}

function inspectAuxiliary() {
  return Object.entries(auxiliary).map(([name, subpaths]) => {
    const root = join(modules, name);
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const resolved = npmLock.packages[`node_modules/${name}`];
    assert.equal(resolved?.resolved, `${registry}/${name}/-/${name.split("/")[1]}-${pkg.version}.tgz`, name);
    assert.equal(pkg.name, name);
    assert.equal(pkg.type, "module");
    const expectedExports = Object.fromEntries(subpaths.map(subpath => {
      const stem = `./dist/${subpath.slice(2)}`;
      return [subpath, { types: `${stem}.d.mts`, import: `${stem}.mjs`, default: `${stem}.mjs` }];
    }));
    assert.equal(JSON.stringify(pkg.exports), JSON.stringify(expectedExports), name);
    const inspected = inspectPlugin(root, subpaths.map(path => `dist/${path.slice(2)}.mjs`), name.split("/")[1]);
    const unproved = Object.entries(inspected.external).filter(([id, kinds]) =>
      !loaders.includes(id) && !(id in trustedExternal && trustedExternal[id] === kinds.join()) &&
      !(id === "@eloqnt/messages/_internal" && name === "@eloqnt/extractor" && kinds.join() === "static"));
    assert.deepEqual(unproved, [], name);
    assert.deepEqual(inspected.problems, [], name);
    // Node may resolve through @eloqnt/node_modules before the project root.
    // Include that intermediate scope in addition to the verified file scopes.
    const dependencies = [...new Set(Object.keys(inspected.external).map(packageName))];
    assert.deepEqual(inspectScope(root, inspected, dependencies), [], name);
    assert.deepEqual(inspectScope(dirname(root), { files: {} }, dependencies), [], name);
    return {
      name, version: pkg.version, exports: expectedExports,
      files: Object.keys(inspected.files), digest: fileSetDigest(inspected.files), dependencies,
    };
  });
}

const surveys = {};
let auxiliaryProofs = [];
let auxiliaryError;
try {
  auxiliaryProofs = inspectAuxiliary();
} catch (error) {
  auxiliaryError = error.message;
}
for (const version of versions) {
  const alias = join(modules, `intl-${version}`);
  const npmPackage = npmLock.packages[`node_modules/intl-${version}`];
  const dist = meta.versions[version].dist;
  assert.equal(npmPackage.resolved, `${registry}/next-intl/-/next-intl-${version}.tgz`, version);
  assert.equal(npmPackage.integrity, dist.integrity, version);
  // npm resolves external dependencies using its normal sibling/nested layout.
  // Rename only the aliased package so all probes resolve the public specifier.
  renameSync(alias, active);
  try {
    const result = surveys[version] = { integrity: npmPackage.integrity };
    const pkg = JSON.parse(readFileSync(join(active, "package.json"), "utf8"));
    assert.equal(pkg.name, "next-intl");
    assert.equal(pkg.version, version);
    const types = pkg.exports?.["./plugin"]?.import?.types;
    result.types = types;
    const rejected = [];
    if (pkg.type !== "module" || ![seedTypes, latestTypes].includes(types) ||
      JSON.stringify(pkg.exports?.["./plugin"]) !== JSON.stringify(pluginExport(types))) {
      rejected.push("unproved plugin export or module mode");
    }
    try {
      result.inspection = inspectPlugin(active);
      const { external, ownership, writes, problems } = result.inspection;
      result.auxiliary = Object.keys(external).some(id => Object.hasOwn(auxiliary, packageName(id)));
      result.dependencies = [...new Set(Object.keys(external)
        .filter(id => !Object.hasOwn(trustedExternal, id) || id === "next/package.json").map(packageName))];
      result.loaders = loaders.filter(loader => Object.hasOwn(external, loader) ||
        result.auxiliary && auxiliaryProofs.some(proof => proof.dependencies.includes(loader)));
      const unproved = Object.entries(external).filter(([id, kinds]) => !loaders.includes(id) &&
        !(Object.hasOwn(trustedExternal, id) && trustedExternal[id] === kinds.join()) &&
        !(auxiliary[packageName(id)]?.includes(id.slice(packageName(id).length).replace(/^\//, "./")) && kinds.join() === "static"));
      if (unproved.length) rejected.push(`unproved external module loading: ${unproved.map(([id]) => id).join(", ")}`);
      if (problems.length) rejected.push("unproved dynamically resolved module");
      const shadowing = inspectScope(active, result.inspection, result.dependencies);
      if (shadowing.length) rejected.push(...shadowing);
      if (result.auxiliary && auxiliaryError) rejected.push(`unproved eager auxiliary package: ${auxiliaryError}`);
      if (ownership.join() !== "Object.assign({},nextConfig,nextIntlConfig)" || writes.some(key => !allowedKeys.has(key))) {
        rejected.push("unproved config forwarding or config keys");
      }
    } catch (error) {
      rejected.push("unproved internal module closure");
      result.inspectionError = error.message;
    }
    result.runtime = {};
    for (const nodeEnv of ["production", "development"]) {
      for (const mode of modes) {
        const key = `${nodeEnv}/${mode}`;
        try {
          const seen = run(mode, nodeEnv);
          if (seen.entry) seen.entry = relative(work, seen.entry);
          result.runtime[key] = seen;
          const failure = runtimeFailure(mode, { ...seen, entry: seen.entry && join(work, seen.entry) });
          if (failure) rejected.push(`${nodeEnv}: ${failure}`);
        } catch (error) {
          rejected.push(`${key} probe failed`);
          result.runtime[key] = { testError: `${error.code ?? error.name}: ${error.message}` };
        }
      }
    }
    if (version.includes("-")) rejected.push("prerelease (outside the stable-release proof)");
    result.rejected = [...new Set(rejected)];
    console.error(`${version}: ${result.rejected.join("; ") || "proved"}`);
  } finally {
    renameSync(active, alias);
  }
}
writeFileSync(join(work, "observations.json"), json(surveys));

if (command !== "--survey") {
  const releaseProofs = {};
  const pathGroups = new Map();
  for (const [version, result] of Object.entries(surveys)) {
    if (result.rejected.length) continue;
    const files = result.inspection.files;
    const paths = Object.keys(files);
    const groupKey = JSON.stringify(paths);
    const group = pathGroups.get(groupKey) ?? pathGroups.size;
    pathGroups.set(groupKey, group);
    releaseProofs[version] = [group, fileSetDigest(files),
      result.dependencies, result.loaders, result.auxiliary, result.types === latestTypes];
  }
  assert(Object.hasOwn(releaseProofs, seed), "baseline release is no longer proved");
  const output = `// Generated by scripts/generate-release-proofs.mjs from npm packages published before ${before}.\n` +
    `export const PLUGIN_PATH_GROUPS: readonly (readonly string[])[] = ${json([...pathGroups.keys()].map(key => JSON.parse(key))).trim()};\n\n` +
    `export const PLUGIN_AUXILIARY = ${json(auxiliaryProofs).trim()} as const;\n\n` +
    `// [path group, file set SHA-256, resolved siblings, native loaders, auxiliary, new types path]\n` +
    `export const PLUGIN_RELEASES: Readonly<Record<string, readonly [number, string, readonly string[], readonly string[], boolean, boolean]>> = {\n` +
    Object.entries(releaseProofs).map(([v, proof]) => `  ${JSON.stringify(v)}: ${JSON.stringify(proof)},\n`).join("") +
    `};\n`;
  if (command === "--write") writeFileSync(generated, output);
  else assert.equal(output, readFileSync(generated, "utf8"), "regenerate release proofs");
}
