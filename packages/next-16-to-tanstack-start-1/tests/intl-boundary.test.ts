import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLUGIN_FILES, PLUGIN_RUNTIME_LOADERS } from "../../next-intl/4/src/fingerprint.ts";
import { runFixture } from "./harness.ts";

const require = createRequire(import.meta.url);
const installed = join(dirname(require.resolve("next-intl/plugin")), "../../..");
const fixture = fileURLToPath(new URL("./fixtures/intl-extension-boundary/", import.meta.url));
const fixtureFiles = ["package.json", "next.config.ts", "tsconfig.json", "app/layout.tsx", "app/page.tsx", "i18n/request.ts", "middleware.ts", "middleware.check.ts"];
const source = Object.fromEntries(fixtureFiles.map(path => [path, readFileSync(join(fixture, path), "utf8")]));
const stock = Object.fromEntries(["package.json", ...Object.keys(PLUGIN_FILES)].map(path =>
  [`node_modules/next-intl/${path}`, readFileSync(join(installed, path), "utf8")]));
const pluginRequire = createRequire(join(installed, "package.json"));
for (const loader of PLUGIN_RUNTIME_LOADERS) {
  stock[`node_modules/${loader}/package.json`] = readFileSync(pluginRequire.resolve(`${loader}/package.json`), "utf8");
  stock[`node_modules/${loader}/index.js`] = readFileSync(pluginRequire.resolve(loader), "utf8");
}

test("stock intl moves only the Next-selected middleware", async () => {
  const result = await runFixture({ ...source, ...stock });
  assert.equal(result.status, "succeeded", result.steps.find(s => s.error)?.error ?? result.error ?? undefined);
  assert.match(result.changes["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts"/);
  assert.doesNotMatch(result.changes["src/start/rsc-requests.ts"]!, /middleware\.check/);
});

test("patched intl remains a pre-write refusal", async () => {
  const path = "node_modules/next-intl/dist/cjs/development/plugin.cjs";
  const result = await runFixture({ ...source, ...stock, [path]: stock[path] + "\n// patch" });
  assert.notEqual(result.status, "succeeded");
  assert.match(result.steps.find(s => s.error)?.error ?? result.error ?? "", /cannot determine.*middleware|pageExtensions/s);
  assert.deepEqual(result.changes, {});
});

test("the package's own plugin export is not the installed dependency", async () => {
  const manifest = JSON.parse(source["package.json"]!);
  const result = await runFixture({
    ...source, ...stock,
    "package.json": JSON.stringify({ ...manifest, name: "next-intl", type: "module", exports: { "./plugin": "./local.cjs" } }),
    "local.cjs": `module.exports = () => config => ({ ...config, pageExtensions: ["check.ts"] });`,
  });
  assert.equal(result.status, "failed");
  assert.match(result.steps.find(s => s.error)?.error ?? result.error ?? "", /cannot determine.*middleware|pageExtensions/s);
  assert.deepEqual(result.changes, {});
});

test("config data fixture keeps the framework-selected middleware", async () => {
  const root = fileURLToPath(new URL("./fixtures/intl-config-data/", import.meta.url));
  const input = Object.fromEntries(fixtureFiles.map(path => [path, readFileSync(join(root, path), "utf8")]));
  const result = await runFixture({ ...input, ...stock });
  assert.equal(result.status, "succeeded", result.steps.find(s => s.error)?.error ?? result.error ?? undefined);
  assert.match(result.changes["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts"/);
  assert.doesNotMatch(result.changes["src/start/rsc-requests.ts"]!, /middleware\.check/);
});

test("unrecognized config data call remains a pre-write refusal", async () => {
  const root = fileURLToPath(new URL("./fixtures/intl-config-data/", import.meta.url));
  const input = Object.fromEntries(fixtureFiles.map(path => [path, readFileSync(join(root, path), "utf8")]));
  input["next.config.ts"] = input["next.config.ts"]!.replace("const joined =", "const unknown = doSomething();\nconst joined =");
  const result = await runFixture({ ...input, ...stock });
  assert.notEqual(result.status, "succeeded");
  assert.deepEqual(result.changes, {});
});

for (const variant of ["list", "headers", "guarded"]) {
  test(`${variant} config data fixture keeps the Next-selected middleware`, async () => {
    const root = fileURLToPath(new URL("./fixtures/intl-config-data/", import.meta.url));
    const input = Object.fromEntries(fixtureFiles.map(path => [path, readFileSync(join(root, path), "utf8")]));
    input["next.config.ts"] = readFileSync(join(root, `variants/${variant}-config.ts.txt`), "utf8");
    input["app/page.tsx"] = readFileSync(join(root, "variants/list-page.tsx.txt"), "utf8");
    const result = await runFixture({ ...input, ...stock });
    assert.equal(result.status, "succeeded", result.steps.find(s => s.error)?.error ?? result.error ?? undefined);
    assert.match(result.changes["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts"/);
    assert.doesNotMatch(result.changes["src/start/rsc-requests.ts"]!, /middleware\.check/);
  });
}


test("a local config wrapper that changes extensions is not the installed plugin", async () => {
  const run = await runFixture({ ...source, ...stock,
    "next.config.ts": readFileSync(join(fixture, "control/next.config.ts"), "utf8"),
    "opaque-wrapper.ts": readFileSync(join(fixture, "control/opaque-wrapper.ts"), "utf8"),
  });
  assert.equal(run.status, "failed");
  assert.match(run.error ?? "", /pageExtensions/);
  assert.deepEqual(run.changes, {});
});

test("proved plugin and evaluated header spreads do not disable the style compiler", async () => {
  const config = source["next.config.ts"]!.replace("const config: NextConfig = {};", `const badges = [{key: 'X-Badge', value: 'mint'}];
const config: NextConfig = {
  experimental: { optimizePackageImports: ['tools'] },
  async headers() { return [{ source: '/:path*', headers: [...badges] }] },
};`);
  const page = `"use client"; export default function Ticket() { return <section><b>mint</b><style jsx>{\`b { color: teal; }\`}</style></section> }`;
  const run = await runFixture({ ...source, ...stock, "next.config.ts": config, "app/page.tsx": page });
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const flags = (run.output as { flagged: { why: string }[] }).flagged;
  assert.deepEqual(flags.filter(f => /styled-jsx|spread options/.test(f.why)), []);
  assert.match(run.changes["vite.config.ts"] ?? run.changes["vite.config.mts"] ?? "", /styledJsx\(/);
  assert.match(run.changes["app.config.ts"]!, /headers: \[\.\.\.badges\]/);
});
