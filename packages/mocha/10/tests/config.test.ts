// .mocharc.* and package.json "mocha", spec files.
import assert from "node:assert/strict";
import { test } from "node:test";
import { query, MOCHA10 } from "./helpers.ts";

const read = (target: Record<string, string>) =>
  query({ "package.json": MOCHA10, "test/a.js": "", ...target }, "test/a.js", `const c = mt.configOf(root); return c && { file: c.file, format: c.format, values: c.values, unreadable: c.unreadable };`);

test("Mocha's config order: .mocharc.js first, then yaml, jsonc, json", async () => {
  assert.deepEqual(await read({ ".mocharc.json": `{"timeout": 5000}`, ".mocharc.js": `module.exports = { spec: ["test/**/*.spec.js"], timeout: 1000 };\n` }), {
    file: ".mocharc.js", format: "js", values: { spec: ["test/**/*.spec.js"], timeout: 1000 }, unreadable: null,
  });
  assert.deepEqual(await read({ ".mocharc.yml": `# comment\nui: bdd\nspec:\n  - test/unit\n  - "test/e2e"\nrecursive: true\ntimeout: 3000\n` }), {
    file: ".mocharc.yml", format: "yaml", values: { ui: "bdd", spec: ["test/unit", "test/e2e"], recursive: true, timeout: 3000 }, unreadable: null,
  });
  assert.deepEqual(await read({ ".mocharc.jsonc": `{\n  // the specs\n  "spec": "test/*.js", /* trailing */\n}` }), {
    file: ".mocharc.jsonc", format: "json", values: { spec: "test/*.js" }, unreadable: null,
  });
});

test("package.json mocha, dynamic js configs", async () => {
  const pkg = JSON.stringify({ devDependencies: { mocha: "^10.0.0" }, mocha: { require: ["ts-node/register"] } });
  assert.deepEqual(await query({ "package.json": pkg, "test/a.js": "" }, "test/a.js", `const c = mt.configOf(root); return [c.file, c.format, c.values];`), [
    "package.json", "package.json", { require: ["ts-node/register"] },
  ]);
  const dynamic = await read({ ".mocharc.cjs": `module.exports = { timeout: process.env.CI ? 10000 : 2000 };\n` });
  assert.deepEqual(dynamic, { file: ".mocharc.cjs", format: "js", values: null, unreadable: "options that aren't literals" });
});

test("spec: defaults, directories, recursive and globs", async () => {
  const files = ["test/a.js", "test/deep/b.js", "test/c.ts", "src/d.spec.js", "test/e.mjs"];
  const check = (target: Record<string, string>) => query({ "package.json": MOCHA10, "test/a.js": "", ...target }, "test/a.js", `return ${JSON.stringify(files)}.map((f) => mt.isTestFile(f));`);
  assert.deepEqual(await check({}), [true, false, false, false, true]);
  assert.deepEqual(await check({ ".mocharc.json": `{"spec": "test", "recursive": true}` }), [true, true, false, false, true]);
  assert.deepEqual(await check({ ".mocharc.json": `{"spec": ["src/**/*.spec.js", "test/*.ts"]}` }), [false, false, true, true, false]);
});
