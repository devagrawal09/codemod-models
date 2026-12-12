// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("lists snapshot-only and assertion-free tests per file, and edits nothing", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { vitest: "^3.2.4" } }),
    "src/a.test.tsx": `import { describe, it, expect } from "vitest";
import { render } from "./render";

describe("Button", () => {
  it("renders", () => {
    expect(render("<Button />")).toMatchSnapshot();
  });
  it("renders inline", () => {
    expect(render("<Button />")).toMatchInlineSnapshot();
    expect(() => render("")).toThrowErrorMatchingSnapshot();
  });
  it("checks text", () => {
    expect(render("<Button />")).toMatchSnapshot();
    expect(render("<Button />")).toContain("Button");
  });
  it("smoke", () => {
    render("<Button />");
  });
  it("empty", () => {});
  it.skip("skipped", () => {});
  it.todo("later");
});
`,
    "src/b.test.ts": `import { test, expect } from "vitest";\ntest("math", () => expect(1).toBe(1));\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(out.files, [
    {
      file: "src/a.test.tsx",
      snapshotOnly: [
        { line: 5, title: "renders", path: ["Button"], matchers: ["toMatchSnapshot"], callsCode: false },
        { line: 8, title: "renders inline", path: ["Button"], matchers: ["toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot"], callsCode: false },
      ],
      noAssertions: [
        { line: 16, title: "smoke", path: ["Button"], matchers: [], callsCode: true },
        { line: 19, title: "empty", path: ["Button"], matchers: [], callsCode: false },
      ],
    },
  ]);
  assert.equal(out.snapshotOnly, 2);
  assert.equal(out.noAssertions, 2);
});

test("globals mode: tests on Vitest's globals are read through the config", async () => {
  const run = await runWorkflow(workflow, {
    target: {
      "package.json": JSON.stringify({ devDependencies: { vitest: "^3.2.4" } }),
      "vitest.config.ts": `export default { test: { globals: true } };\n`,
      "src/a.test.js": `test("snap", () => expect(1).toMatchSnapshot());\n`,
    },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files.map((f: any) => f.snapshotOnly.map((r: any) => r.title)), [["snap"]]);
});
