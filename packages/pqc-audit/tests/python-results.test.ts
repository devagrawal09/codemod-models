import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("resolved Python factories link callers to the returned key, and terminal guards narrow its class", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-results", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const uses = (out.observations.uses as any[]).filter((use) => use.file === "consumer.py");
  assert.deepEqual(uses.map((use) => [use.line, use.callee, use.family]), [
    [5, "fetch", "unknown"],
    [8, "public_key", "ECDSA"],
    [9, "public_numbers", "ECDSA"],
    [10, "private_numbers", "ECDSA"],
    [18, "fetch", "unknown"],
    [21, "private_numbers", "unknown"],
    [24, "fetch", "unknown"],
    [32, "public_key", "ECDSA"],
    [32, "public_numbers", "ECDSA"],
    [42, "fetch", "unknown"],
    [48, "read_key", "unknown"],
    [48, "private_numbers", "unknown"],
    [51, "public_key", "ECDSA"],
    [51, "public_numbers", "ECDSA"],
  ]);
  assert.deepEqual(uses[0].resolution.definedAt, { file: "factory.py", line: 6 });
  assert.equal(uses[0].resolution.via, "wrapper");
  assert.ok(out.report.findings.some((finding: any) => finding.file === "consumer.py" && finding.line === 5 && finding.operation === "key-import"));
  assert.ok(out.report.findings.some((finding: any) => finding.file === "consumer.py" && finding.line === 9 && finding.operation === "key-export"));
});
