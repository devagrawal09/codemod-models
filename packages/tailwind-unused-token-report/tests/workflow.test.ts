import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";
import type { Report } from "../workflow.ts";

const workflow = new URL("../workflow.ts", import.meta.url);

for (const { name, input, expected } of fixtures(
  new URL("./fixtures/workflow", import.meta.url),
)) {
  test(`workflow: ${name} is read-only`, async () => {
    const run = await runWorkflow(workflow, { target: input, host: "quickjs" });
    assertTree(run, expected);
    const report = run.output as unknown as Report;
    assert.equal(report.definitions, 4);
    assert.equal(report.imports, 1);
    assert.equal(report.staticUtilities, 3);
    assert.deepEqual(
      report.unused.map(({ namespace, name, location }) => [
        namespace,
        name,
        location.path,
      ]),
      [["color", "idle", "style.css"]],
    );
  });
}
