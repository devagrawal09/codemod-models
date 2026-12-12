import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

async function report(source: string) {
  const run = await runWorkflow(workflow, {
    target: {
      "package.json": JSON.stringify({ devDependencies: { vitest: "^3.2.4" } }),
      "src/a.test.ts": source,
    },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  return run.output;
}

test("a test asserting through its context's expect has assertions", async () => {
  assert.deepEqual(await report(`import { test } from "vitest";
test("ctx", ({ expect }) => { expect(1).toBe(1); });
test("alias", ({ expect: check }) => { check.soft(1).toBe(1); });
test("member", ctx => ctx.expect(1).toBe(1));
test("typed member", (ctx: TestContext) => ctx.expect(1).toBe(1));
test.for([1])("row", (n, { expect }) => expect(n).toBe(1));
`), { files: [], snapshotOnly: 0, noAssertions: 0 });
});

test("a concurrent test that only snapshots through its context's expect is snapshot-only", async () => {
  assert.deepEqual(await report(`import { test } from "vitest";
test.concurrent("snapshot", ({ expect }) => expect(1).toMatchSnapshot());
`), {
    files: [{
      file: "src/a.test.ts",
      snapshotOnly: [{ line: 2, title: "snapshot", path: [], matchers: ["toMatchSnapshot"], callsCode: false }],
      noAssertions: [],
    }],
    snapshotOnly: 1,
    noAssertions: 0,
  });
});

test("a test asserting with Vitest's assert has assertions", async () => {
  assert.deepEqual(await report(`import { test, assert as check, expect } from "vitest";
test("assert method", () => check.equal(1, 1));
test("assert callable", () => check(true));
test("mixed", () => { expect(1).toMatchSnapshot(); check.equal(1, 1); });
`), { files: [], snapshotOnly: 0, noAssertions: 0 });
});

test("unrelated and shadowed bindings are not assertions", async () => {
  assert.deepEqual(await report(`import { test, assert } from "vitest";
test("shadowed", ({ expect }) => {
  const local = (expect, assert) => { expect(1).toBe(1); assert.equal(1, 1); };
  local(fakeExpect, fakeAssert);
});
test.each([{ expect: fakeExpect }])("table data", ({ expect }) => expect(1).toBe(1));
test.for([{ expect: fakeExpect }])("row data", row => row.expect(1).toBe(1));
`), {
    files: [{
      file: "src/a.test.ts",
      snapshotOnly: [],
      noAssertions: [
        { line: 2, title: "shadowed", path: [], matchers: [], callsCode: true },
        { line: 6, title: "table data", path: [], matchers: [], callsCode: true },
        { line: 7, title: "row data", path: [], matchers: [], callsCode: true },
      ],
    }],
    snapshotOnly: 0,
    noAssertions: 3,
  });
});
