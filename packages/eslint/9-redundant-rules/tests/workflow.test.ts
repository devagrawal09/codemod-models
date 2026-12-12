// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const ESLINT9 = JSON.stringify({ devDependencies: { eslint: "^9.39.0" } });

test("rules set again for the same files, and offs nothing enables; edits nothing", async () => {
  const target = {
    "package.json": ESLINT9,
    "eslint.config.js": `const js = require("@eslint/js");
module.exports = [
  { rules: { "no-console": "off", semi: ["error", "always"], quotes: ["error", "single"] } },
  { files: ["**/*.ts"], rules: { semi: "off" } },
  { rules: { semi: ["error", "never"], quotes: "warn", eqeqeq: 2 } },
  { rules: { eqeqeq: 2 } },
  js.configs.recommended,
  { rules: { "no-unused-vars": "off" } },
];
`,
    "pkg/eslint.config.mjs": `export default [{ rules: { semi: 2 } }];
`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  assert.deepEqual((run.output as any).files, [
    {
      file: "eslint.config.js",
      unreadable: null,
      overridden: [
        { rule: "semi", line: 3, by: 5, same: false },
        { rule: "eqeqeq", line: 5, by: 6, same: true },
      ],
      deadOffs: [{ rule: "no-console", line: 3 }],
    },
  ]);
});

test("a config built by code is reported unreadable; another ESLint major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: {
      "package.json": ESLINT9,
      "eslint.config.js": `export default make();
`,
      "old/package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0" } }),
      "old/eslint.config.js": `export default [{ rules: { a: "off" } }];
`,
    },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, [{ file: "eslint.config.js", unreadable: "the export isn't an array or a defineConfig call: make()", overridden: [], deadOffs: [] }]);
});
