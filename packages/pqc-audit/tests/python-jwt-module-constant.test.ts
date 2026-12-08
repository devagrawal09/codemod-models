import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

// fastapi-template shape: the JWT algorithm is a constant in another module (`security.ALGORITHM`).
// HS256 is HMAC, not public-key crypto: it must stay out of the report, while RS256 read the same
// way is a finding.
test("a JWT algorithm constant from another module: HS256 is out of scope, RS256 is a finding", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-jwt-module-constant", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const findings = out.report.findings
    .filter(({ verdict }: { verdict: string }) => verdict !== "rejected")
    .map(({ file, line, operation, asset }: { file: string; line: number; operation: string; asset: { family: string } }) => [file, line, operation, asset.family]);
  assert.deepEqual(findings.sort(), [
    ["backend/app/utils.py", 15, "jwt-sign", "RSA"],
    ["backend/app/utils.py", 19, "jwt-verify", "RSA"],
  ]);
});
