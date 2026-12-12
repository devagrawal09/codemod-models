import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("lists, per package, what blocks each CommonJS file from ESM, and require cycles", async () => {
  const target = {
    "package.json": JSON.stringify({ name: "app" }),
    "src/index.js": `const config = require("./config.json");
const plugin = require(process.env.PLUGIN);
if (require.main === module) start();
module.exports = { config, plugin };
`,
    "src/ready.js": `const path = require("node:path");\nexports.root = path.join(__dirname, "..");\n`,
    "src/a.js": `const b = require("./b");\nexports.a = 1;\n`,
    "src/b.js": `const a = require("./a.js");\nexports[a.name] = 2;\n`,
    "src/esm.mjs": `export default 1;\n`,
    "src/mixed.js": `import x from "./x.js";\nmodule.exports = x;\n`,
    "tools/package.json": JSON.stringify({ name: "tools", type: "commonjs" }),
    "tools/run.cjs": `function f() { return this; }\ndelete require.cache[key];\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.steps.find((s) => s.error)?.error ?? run.error ?? undefined);
  assert.deepEqual(run.changes, {}, "edits nothing");
  const out = run.output as any;
  assert.deepEqual(out.files.map((f: any) => [f.file, f.kind, f.source, f.blockers.map((b: any) => `${b.kind}:${b.line}`), f.notes.map((n: any) => `${n.kind}:${n.line}`)]), [
    ["src/a.js", "commonjs", "default", [], []],
    ["src/b.js", "commonjs", "default", ["computed-export:2"], []],
    ["src/index.js", "commonjs", "default", ["dynamic-require:2", "require-main:3", "module-value:3"], ["json-require:1"]],
    ["src/mixed.js", "commonjs", "default", ["mixed-syntax:1"], []],
    ["src/ready.js", "commonjs", "default", [], []],
    ["tools/run.cjs", "commonjs", "extension", ["sloppy-this:1", "require-cache:2"], []],
  ]);
  assert.deepEqual(out.cycles, [["src/a.js", "src/b.js"]]);
  assert.deepEqual(out.packages, [
    { packageJson: "package.json", files: 5, ready: 2, blocked: 3, blockers: { "computed-export": 1, "dynamic-require": 1, "require-main": 1, "module-value": 1, "mixed-syntax": 1 } },
    { packageJson: "tools/package.json", files: 1, ready: 0, blocked: 1, blockers: { "sloppy-this": 1, "require-cache": 1 } },
  ]);
});
