import { test } from "node:test";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const cases = fixtures(new URL("./fixtures/workflow", import.meta.url));

for (const { name, input, expected } of cases) {
  test(`workflow: ${name}, then rerun`, async () => {
    const first = await runWorkflow(workflow, {
      target: input,
      host: "quickjs",
    });
    assertTree(first, expected);
    const second = await runWorkflow(workflow, {
      target: first.files,
      host: "quickjs",
    });
    assertTree(second, expected);
    assertTree(second, first.files);
  });
}
