import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust KMS requests distinguish asymmetric, symmetric and post-quantum algorithms", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/rust-kms", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const uses = out.observations.rustUses.filter((use: any) => use.file === "src/lib.rs");
  const live = uses.filter((use: any) => use.proposed !== "out_of_scope");
  assert.deepEqual(live.map((use: any) => [use.line, use.api.split("::").at(-1), use.operation, use.family, use.key_bits]), [
    [17, "create_key", "keygen", "RSA", 3072],
    [18, "create_key", "keygen", "ML-DSA", null],
    [19, "create_key", "keygen", "ML-KEM", null],
    [23, "sign", "sign", "RSA", null],
    [24, "verify", "verify", "ECDSA", null],
    [25, "sign", "sign", "unknown", null],
    [26, "get_public_key", "key-export", "unknown", null],
    [27, "encrypt", "encrypt", "RSA", null],
    [34, "create_crypto_key", "keygen", "ECDSA", 256],
    [46, "create_crypto_key", "keygen", "RSA", 2048],
    [53, "asymmetric_sign", "sign", "unknown", null],
    [54, "get_public_key", "key-export", "unknown", null],
    [60, "asymmetric_decrypt", "decrypt", "unknown", null],
    [65, "create_key", "keygen", "RSA", 4096],
    [66, "create_key", "keygen", "EC", 256],
    [72, "sign", "sign", "RSA", null],
    [73, "verify", "verify", "ECDSA", 256],
    [75, "encrypt", "encrypt", "RSA", null],
    [77, "get_key", "key-export", "unknown", null],
    [95, "sign", "sign", "ML-DSA", null],
    [96, "encapsulate", "kem", "ML-KEM", null],
  ]);
  assert.ok(live.every((use: any) => use.proposed === "needs_validation"));
  const excluded = uses.filter((use: any) => use.proposed === "out_of_scope");
  assert.deepEqual(excluded.map((use: any) => use.line), [20, 21, 22, 28, 29, 30, 47, 55, 56, 69, 74, 76, 91]);
  assert.ok(excluded.every((use: any) => use.family === "symmetric"));
  const findings = out.report.findings.filter((finding: any) => finding.file === "src/lib.rs");
  assert.deepEqual(findings.map((finding: any) => finding.line), live.map((use: any) => use.line));
  assert.ok(findings.every((finding: any) => finding.kms));
  assert.deepEqual(findings.filter((finding: any) => finding.asset.quantum_status === "post_quantum").map((finding: any) => finding.line), [18, 19, 95, 96]);
  assert.equal(findings.find((finding: any) => finding.line === 27)?.asset.quantum_status, "vulnerable");
});
