import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";
import { PLUGIN_RUNTIME_LOADERS } from "../src/fingerprint.ts";
import { inspectPlugin } from "../scripts/inspect-plugin.mjs";

const require = createRequire(import.meta.url);
const model = fileURLToPath(new URL("..", import.meta.url));
const recent = "next-intl-proof-neighbor";
const latest = "next-intl-proof-current";
const pluginRoot = "node_modules/next-intl";
const manifest = `${pluginRoot}/package.json`;
const cjs = `${pluginRoot}/dist/cjs/development/plugin.cjs`;

function stock(alias: string): Record<string, string> {
  const installed = join(dirname(require.resolve(`${alias}/plugin`)), "../../..");
  const target: Record<string, string> = { "package.json": '{"name":"synthetic-config"}' };
  function copy(from: string, to: string, paths: string[]) {
    for (const path of ["package.json", ...paths]) target[`${to}/${path}`] = readFileSync(join(from, path), "utf8");
  }
  copy(installed, pluginRoot, Object.keys(inspectPlugin(installed).files));
  const pluginRequire = createRequire(join(installed, "package.json"));
  for (const loader of PLUGIN_RUNTIME_LOADERS) {
    target[`node_modules/${loader}/package.json`] = readFileSync(pluginRequire.resolve(`${loader}/package.json`), "utf8");
    target[`node_modules/${loader}/index.js`] = readFileSync(pluginRequire.resolve(loader), "utf8");
  }
  if (alias === latest) {
    for (const [name, subpaths] of [
      ["@eloqnt/extractor", ["_internal"]],
      ["@eloqnt/messages", ["_internal", "_internal-codec"]],
    ] as const) {
      const root = join(dirname(pluginRequire.resolve(`${name}/_internal`)), "..");
      const closure = inspectPlugin(root, subpaths.map(path => `dist/${path}.mjs`), posix.basename(name));
      copy(root, `node_modules/${name}`, Object.keys(closure.files));
    }
  }
  return target;
}

test("published releases are admitted only with the exact plugin installation", async () => {
  const original = stock("next-intl");
  const neighbor = stock(recent);
  const current = stock(latest);
  const missing = { ...neighbor };
  delete missing[cjs];
  const parsed = JSON.parse(neighbor[manifest]!);
  const currentChunk = Object.keys(current).find(path =>
    path.startsWith(`${pluginRoot}/dist/cjs/development/`) && path !== cjs)!;
  assert.ok(currentChunk, "the later plugin has a separate CJS chunk");
  const extractor = "node_modules/@eloqnt/extractor/package.json";
  const extractorManifest = JSON.parse(current[extractor]!);
  const cases: Record<string, FileTree> = {
    original,
    neighbor,
    current,
    missing,
    altered: { ...neighbor, [cjs]: "module.exports = () => () => ({pageExtensions: ['changed']});" },
    alteredInternal: {
      ...neighbor,
      [`${pluginRoot}/dist/esm/production/plugin/getNextConfig.js`]: "export default () => ({pageExtensions: ['changed']});",
    },
    alteredCjsChunk: { ...current, [currentChunk]: "module.exports = {};" },
    wrongVersion: { ...neighbor, [manifest]: JSON.stringify({ ...parsed, version: "4.99.99" }) },
    mismatchedRelease: { ...neighbor, [manifest]: original[manifest]! },
    wrongName: { ...neighbor, [manifest]: JSON.stringify({ ...parsed, name: "another-owner" }) },
    wrongExports: {
      ...neighbor,
      [manifest]: JSON.stringify({ ...parsed, exports: { "./plugin": "./other.cjs" } }),
    },
    reorderedExports: {
      ...neighbor,
      [manifest]: JSON.stringify({
        ...parsed,
        exports: {
          "./plugin": { default: parsed.exports["./plugin"].default, ...parsed.exports["./plugin"] },
        },
      }),
    },
    selfReference: {
      ...neighbor,
      "package.json": JSON.stringify({ name: "next-intl", exports: { "./plugin": "./local.cjs" } }),
    },
    nestedScope: { ...neighbor, [`${pluginRoot}/dist/esm/package.json`]: '{"type":"commonjs"}' },
    nestedLoader: {
      ...neighbor,
      [`${pluginRoot}/dist/cjs/node_modules/@swc/core/package.json`]: '{"name":"@swc/core"}',
    },
    nestedLoaderFile: {
      ...neighbor,
      [`${pluginRoot}/dist/cjs/node_modules/@swc/core.js`]: "module.exports = {};",
    },
    nestedNext: {
      ...neighbor,
      [`${pluginRoot}/node_modules/next/package.json`]: '{"name":"next","version":"16.4.6"}',
    },
    wrongLoader: {
      ...neighbor,
      "node_modules/@swc/core/package.json": '{"name":"@swc/core","version":"1.15.0","main":"index.js"}',
    },
    patchedAuxiliary: {
      ...current,
      "node_modules/@eloqnt/messages/dist/_internal.mjs": "export const getFormatExtension = () => null;",
    },
    spoofedAuxiliary: {
      ...current,
      [extractor]: JSON.stringify({ ...extractorManifest, version: "0.1.99" }),
    },
    changedAuxiliaryExports: {
      ...current,
      [extractor]: JSON.stringify({ ...extractorManifest, exports: { "./_internal": "./elsewhere.mjs" } }),
    },
    auxiliaryShadow: {
      ...current,
      "node_modules/@eloqnt/node_modules/@eloqnt/messages/package.json": '{"name":"@eloqnt/messages"}',
    },
    linkedEntry: { ...original },
    linkedLoaderOverride: {
      ...neighbor,
      "alternate.js": "module.exports = {};",
    },
  };
  const target: FileTree = Object.fromEntries(Object.entries(cases).flatMap(([dir, entries]) =>
    Object.entries(entries).map(([path, text]) => [`${dir}/${path}`, text])));
  const work = mkdtempSync(join(model, ".model-test-"));
  try {
    const fixture = join(work, "target");
    for (const [path, content] of Object.entries(target)) {
      const file = join(fixture, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    const linkedEntry = join(fixture, "linkedEntry", cjs);
    rmSync(linkedEntry);
    symlinkSync(join(fixture, "original", cjs), linkedEntry);
    const linkedLoader = join(fixture, "linkedLoaderOverride", pluginRoot, "dist/cjs/node_modules/@swc/core.js");
    mkdirSync(dirname(linkedLoader), { recursive: true });
    symlinkSync(join(fixture, "linkedLoaderOverride", "alternate.js"), linkedLoader);
    const workflow = join(work, "workflow.ts");
    writeFileSync(workflow, `
import { step } from "codemod/workflow";
import { stringPluginPreservesPageExtensions } from "../src/index.ts";
export default async function main({ params }) {
  return step("verify-plugin", () => Object.fromEntries(params.dirs.map(dir =>
    [dir, stringPluginPreservesPageExtensions(dir)])));
}
`);
    writeFileSync(join(work, "codemod.yaml"),
      'schema_version: "1.0"\nname: next-intl-proof-test\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n');
    const run = await runWorkflow(workflow, { target: fixture, params: { dirs: Object.keys(cases) }, host: "quickjs" });
    assert.equal(run.status, "succeeded", run.steps.at(-1)?.error ?? run.error);
    assert.deepEqual(run.changes, {});
    assert.deepEqual(run.steps.at(-1)?.result, Object.fromEntries(Object.keys(cases).map(dir =>
      [dir, ["original", "neighbor", "current"].includes(dir)])));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
