import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Python Vault SSH CA keygen requires the versioned REST operation and JSON flag, or the modeled hvac client", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/vault-ssh", { output: "full", rust: "[]" });
  assert.deepEqual(out.coverage.notCovered, []);
  assert.deepEqual(out.observations.uses.map((use: any) => [use.line, use.operation, use.family, use.algorithm, use.protocol]), [
    [6, "keygen", "EdDSA", "Ed25519", "SSH"],
    [7, "keygen", "RSA", "RSA", "SSH"],
    [8, "keygen", "ECDSA", "ECDSA", "SSH"],
    [18, "keygen", "EdDSA", "Ed25519", "SSH"],
    [19, "keygen", "RSA", "RSA", "SSH"],
  ]);
  assert.deepEqual(out.observations.uses.map((use: any) => use.proposed),
    ["confirmable", "needs_validation", "needs_validation", "confirmable", "needs_validation"]);
});
