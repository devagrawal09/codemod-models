// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("lists what blocks each config, and eslint-env comments; edits nothing", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0" } }),
    ".eslintrc.js": `const base = require("./base");
module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  extends: ["eslint:recommended", "plugin:old/recommended", "./local.js"],
  plugins: ["new", "gone"],
  overrides: [{ files: ["*.md"], processor: "markdown/markdown" }],
};
`,
    "packages/web/.eslintrc.yml": "env: { browser: true }\n",
    "node_modules/eslint-plugin-old/package.json": JSON.stringify({ version: "1.2.0", peerDependencies: { eslint: "^7.0.0 || ^8.0.0" } }),
    "node_modules/eslint-plugin-new/package.json": JSON.stringify({ version: "5.0.0", peerDependencies: { eslint: "^8.57.0 || ^9.0.0" } }),
    "src/a.js": `/* eslint-env node, mocha */\nmodule.exports = 1;\n`,
    "src/b.js": `// eslint-env browser\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(out.configs, [
    {
      file: ".eslintrc.js",
      format: "js",
      static: false,
      blockers: [
        { kind: "needs-running", detail: "the file runs code besides exporting the config" },
        { kind: "custom-parser", detail: "parser @typescript-eslint/parser" },
        { kind: "path-extends", detail: "extends ./local.js" },
        { kind: "processor", detail: "overrides[*.md] processor markdown/markdown" },
        { kind: "not-installed", detail: "eslint-plugin-gone isn't in node_modules; its eslint peer is unknown" },
        { kind: "plugin-before-9", detail: "eslint-plugin-old@1.2.0 takes eslint ^7.0.0 || ^8.0.0" },
      ],
    },
    {
      file: "packages/web/.eslintrc.yml",
      format: "yaml",
      static: true,
      blockers: [{ kind: "nested", detail: "flat config has no cascade: packages/web's settings need a files-scoped object in the root config" }],
    },
  ]);
  assert.equal(out.blocked, 2);
  assert.deepEqual(out.envComments, [{ file: "src/a.js", comments: [{ line: 1, envs: ["node", "mocha"] }] }]);
});

test("a package on ESLint 9 is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { eslint: "^9.0.0" } }), ".eslintrc.json": `{"parser": "x"}` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).configs, []);
});
