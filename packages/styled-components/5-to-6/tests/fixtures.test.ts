import { test } from "node:test";
import assert from "node:assert/strict";
import { assertTree, fixtures, runCallback, runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const probe = new URL("./probe.ts", import.meta.url);

for (const { name, input, expected } of fixtures(new URL("./fixtures", import.meta.url))) {
  test(`preview: ${name}`, async () => {
    const language = input.endsWith(".tsx") ? "tsx" : input.endsWith(".ts") ? "typescript" : "javascript";
    assertTree(await runCallback(probe, { target: input, language }), expected);
  });
  test(`workflow: ${name}, then rerun`, async () => {
    const first = await runWorkflow(workflow, { target: input, host: "quickjs" });
    assertTree(first, expected);
    const second = await runWorkflow(workflow, { target: first.files, host: "quickjs" });
    assertTree(second, expected);
    assert.deepEqual(second.changes, {});
  });
}
