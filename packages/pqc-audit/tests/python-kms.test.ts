import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";
import { auditSource, type PyUse } from "../src/python.ts";
import { CLI, run } from "./harness.ts";

const files = ["services.py", "keyrings.py"];
const libraries = pyModels.flatMap((model) => model().security());
const rows = (uses: PyUse[], file: string) => uses.filter((u) => u.file === file).map((u) => [u.line, u.operation, u.family, u.key_bits]);
const cases: Record<string, unknown[][]> = {
  "services.py": [
    [8, "keygen", "ECC", 256], [9, "keygen", "ML-DSA", null], [10, "keygen", "ML-KEM", null],
    [11, "keygen", "symmetric", null], [12, "keygen", "symmetric", null], [13, "keygen", "symmetric", null],
    [14, "sign", "RSA", null], [15, "verify", "ML-DSA", null], [16, "key-export", "unknown", null],
    [17, "encrypt", "RSA", null], [18, "encrypt", "symmetric", null], [19, "encrypt", "symmetric", null],
    [20, "kem", "ML-KEM", null], [21, "keygen", "unknown", null],
    [27, "keygen", "RSA", 3072], [28, "keygen", "ECDSA", 256], [31, "keygen", "ML-DSA", null],
    [32, "keygen", "symmetric", null], [33, "sign", "unknown", null], [34, "decrypt", "unknown", null],
    [35, "key-export", "unknown", null],
    [39, "keygen", "RSA", 3072], [40, "keygen", "ECC", 384], [41, "keygen", "symmetric", null],
    [43, "sign", "ECDSA", 256], [44, "verify", "RSA", null], [45, "encrypt", "RSA", null], [46, "encrypt", "symmetric", null],
  ],
  "keyrings.py": [
    [12, "key-import", "RSA", null], [14, "key-import", "symmetric", null],
    [16, "key-import", "RSA", null], [17, "key-import", "RSA", null],
  ],
};

function check(uses: PyUse[], file: string) {
  assert.deepEqual(rows(uses, file), cases[file]);
  for (const use of uses.filter((u) => u.file === file))
    assert.equal(use.proposed === "out_of_scope", use.family === "symmetric");
  if (file === "services.py") assert.equal(uses.find((u) => u.file === file && u.line === 27)?.proposed, "needs_validation");
  if (file === "keyrings.py") {
    assert.equal(uses.find((u) => u.file === file && u.line === 16)?.algorithm, "RSA-OAEP with SHA-512");
    assert.equal(uses.find((u) => u.file === file && u.line === 17)?.algorithm, "RSAES-OAEP with SHA-256");
  }
}

test("KMS facts require an SDK receiver and separate symmetric, classical and PQ algorithms", () => {
  for (const file of files) {
    const scan = auditSource(file, readFileSync(new URL(`fixtures/python-kms/${file}`, import.meta.url), "utf8"), libraries);
    assert.deepEqual(scan.notInApiTable, []);
    check(scan.uses, file);
  }
});

test("the workflow excludes symmetric KMS operations and reports modeled PQ algorithms as post-quantum", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-kms", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const uses = out.observations.uses as PyUse[];
  for (const file of files) check(uses, file);
  for (const use of uses) {
    const findings = out.report.findings.filter((f: any) => f.file === use.file && f.line === use.line);
    if (use.family === "symmetric") assert.deepEqual(findings, []);
    if (use.family === "ML-DSA" || use.family === "ML-KEM")
      assert.deepEqual(findings.map((f: any) => f.asset.quantum_status), ["post_quantum"], `${use.file}:${use.line}`);
  }
});
