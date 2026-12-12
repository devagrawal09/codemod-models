import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTree, runWorkflow } from "codemod/testing";

test("report a query that uses an imported model without changing either file", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const target = new URL(
    "./fixtures/javascript/project-imported/input/",
    import.meta.url,
  );
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assertTree(run, target);
  const findings = run.logs.flatMap(({ line }) =>
    line.startsWith("[") ? JSON.parse(line) : [],
  );
  assert.deepEqual(
    findings.map(({ model, fields, queryLocation, schemaLocation, reason }) => [
      model,
      fields,
      queryLocation.path,
      schemaLocation.path,
      reason,
    ]),
    [["Person", ["name"], "query.js", "model.js", "no-declared-leading-index"]],
  );
});
