import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertTree, runWorkflow } from "codemod/testing";

test("the workflow reports a cross-file resource and leaves both files unchanged", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const fixture = new URL("./fixtures/javascript/cross-file/", import.meta.url);
  const target = new URL("input/", fixture);
  const expected = JSON.parse(readFileSync(new URL("data.json", fixture), "utf8"));

  const first = await runWorkflow(workflow, { target, host: "quickjs" });
  const second = await runWorkflow(workflow, { target: first.files, host: "quickjs" });
  for (const run of [first, second]) {
    assertTree(run, target);
    assert.deepEqual(run.changes, {});
    assert.deepEqual(
      run.logs.filter(({ line }) => line.startsWith('{"file":')).map(({ line }) => JSON.parse(line)),
      expected.filter(({ data }: { data: unknown[] }) => data.length)
        .map(({ file, data }: { file: string; data: unknown[] }) => ({ file, result: data })),
    );
  }
});
