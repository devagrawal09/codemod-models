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

test("Python receiver forwarding follows exact callees, formals and returned values", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-receiver-forwarding", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const uses = out.observations.uses as any[];
  assert.deepEqual(uses.filter((use) => use.operation !== "keygen").map((use) => [
    use.file, use.line, use.callee, use.operation, use.algorithm, use.key_bits,
  ]), [
    ["consumer.py", 14, "relay", "sign", "Ed25519", 256],
    ["consumer.py", 15, "conditional", "sign", "Ed448", 448],
    ["consumer.py", 16, "serialize", "key-export", "RSA", 3072],
    ["consumer.py", 22, "apply_signature", "sign", "Ed448", 448],
    ["consumer.py", 31, "conditional_expression", "sign", "Ed25519", 256],
    ["consumer.py", 33, "attach_signature", "jwt-sign", "ECDSA P-384", 384],
    ["consumer.py", 34, "attach_signature", "jwt-sign", null, null],
    ["helpers.py", 36, "sign", "sign", "Ed25519", 256],
  ]);
  const forwarded = uses.filter((use) => use.resolution.via === "forwarded-receiver");
  assert.deepEqual(forwarded.map((use) => use.resolution.definedAt), [
    { file: "helpers.py", line: 5 }, { file: "helpers.py", line: 5 },
    { file: "helpers.py", line: 21 }, { file: "helpers.py", line: 5 },
    { file: "helpers.py", line: 60 }, { file: "helpers.py", line: 69 }, { file: "helpers.py", line: 69 },
  ]);
  assert.deepEqual(forwarded[2].algorithmSource.keyOrigin, {
    file: "consumer.py", line: 13, api: "cryptography.hazmat.primitives.asymmetric.rsa.generate_private_key",
  });
});
