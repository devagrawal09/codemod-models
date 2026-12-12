import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertTree, runWorkflow } from "codemod/testing";
import type { DomPropFinding } from "../src/index.ts";

test("the workflow reports potential intrinsic DOM leaks without editing", async () => {
  const workflow = new URL("../workflow.ts", import.meta.url);
  const fixture = new URL("./fixtures/tsx/component/", import.meta.url);
  const target = new URL("input.tsx", fixture);
  const [expected] = JSON.parse(readFileSync(new URL("data.json", fixture), "utf8"));
  const prefix = "STYLED_DOM_PROP_REPORT ";

  const first = await runWorkflow(workflow, { target, host: "quickjs" });
  const second = await runWorkflow(workflow, { target: first.files, host: "quickjs" });
  for (const run of [first, second]) {
    assertTree(run, target);
    assert.deepEqual(run.changes, {});
    const findings: DomPropFinding[] = run.logs.flatMap(({ line }) =>
      line.startsWith(prefix) ? JSON.parse(line.slice(prefix.length)) : [],
    );
    assert.deepEqual(findings.map((finding) => [
      finding.component, finding.element, finding.prop, finding.evidence,
      finding.componentLocation.line, finding.evidenceLocations.map(({ line }) => line),
    ]), expected.data);
    assert.ok(findings.every(({ potential }) => potential));
  }
});
