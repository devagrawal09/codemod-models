// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("lists focused and skipped tests per file, and edits nothing", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { jest: "^29.7.0" } }),
    "src/a.test.js": `describe.only("suite", () => {
  fit("focused", () => {});
  it.only("only", () => {});
  xit("off", () => {});
  it.skip("skipped", () => {});
  it.todo("later");
  it("runs", () => {});
});
xdescribe("off suite", () => {
  test.skip.each([[1]])("row %i", () => {});
});
`,
    "src/b.test.ts": `import { it as check } from "@jest/globals";\ncheck.only("aliased", () => {});\n`,
    "src/clean.test.js": `it("only runs", () => {});\n`,
    "src/local.test.js": `const it = { only: () => {} };\nit.only("not jest");\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(
    out.files.map((f: any) => [f.file, f.focused.map((m: any) => `${m.line} ${m.call} ${m.title}`), f.skipped.map((m: any) => `${m.line} ${m.call} ${m.title}`)]),
    [
      ["src/a.test.js", ["1 describe.only suite", "2 fit focused", "3 it.only only"], ["4 xit off", "5 it.skip skipped", "6 it.todo later", "9 xdescribe off suite", "10 test.skip.each([[1]]) row %i"]],
      ["src/b.test.ts", ["2 check.only aliased"], []],
    ],
  );
  assert.equal(out.focused, 4);
  assert.equal(out.skipped, 5);
});

test("a project on another Jest major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { jest: "^27.0.0" } }), "src/a.test.js": `it.only("x", () => {});\n` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, []);
});

test("it imported from a local module isn't a Jest test", async () => {
  const run = await runWorkflow(workflow, {
    target: {
      "package.json": JSON.stringify({ devDependencies: { jest: "^29.7.0" } }),
      "src/a.test.js": `import { it } from "./helper.js";\nit.only("helper");\ntest.only("Jest", () => {});\n`,
      "src/helper.js": `export const it = { only() {} };`,
    },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.output, {
    files: [{ file: "src/a.test.js", focused: [{ line: 3, kind: "test", call: "test.only", title: "Jest" }], skipped: [] }],
    focused: 1,
    skipped: 0,
  });
});

for (const [kind, source] of [
  ["require", `const { it } = require("@jest/globals");\nit.only("focused", () => {});\n`],
  ["namespace", `import * as g from "@jest/globals";\ng.it.only("focused", () => {});\n`],
  ["dynamic-import", `const globals = await import("@jest/globals");\n`],
] as const) {
  test(`reports an unread ${kind} binding from @jest/globals`, async () => {
    const run = await runWorkflow(workflow, {
      target: {
        "package.json": JSON.stringify({ devDependencies: { jest: "^29.7.0" } }),
        "src/a.test.js": source,
      },
      host: "quickjs",
    });
    assert.ok(run.ok, run.error ?? undefined);
    assert.deepEqual(run.changes, {});
    assert.deepEqual(run.output, {
      files: [{ file: "src/a.test.js", focused: [], skipped: [], unread: [{ kind, line: 1 }] }],
      focused: 0,
      skipped: 0,
    });
  });
}
