import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("direct imports carry fail-closed verification without guessing the algorithm", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/fail-closed", { output: "full", rust: "[]" });
  assert.deepEqual(out.coverage.notCovered, []);
  const findings = out.report.findings.filter((finding: any) => finding.file === "callers.ts");
  assert.deepEqual(findings.map((finding: any) => [finding.line, finding.operation, finding.asset.family]), [
    [4, "jwt-verify", "unknown"],
    [5, "verify", "unknown"],
  ]);
  assert.ok(findings.every((finding: any) =>
    finding.how.some((item: any) => item.what === "successful wrapper completion requires verification; rejection propagates here")));
});
