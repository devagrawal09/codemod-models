import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust key exports follow modeled Result factories and their exact pattern bindings", { skip: CLI ? false : "set CODEMOD_BIN" }, () => {
  const out = run("../workflow.ts", "fixtures/rust-result-receivers", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const exports = out.observations.rustUses.filter((use: any) => use.operation === "key-export");
  assert.deepEqual(exports.map((use: any) => `${use.file}:${use.line} ${use.api} ${use.family} ${use.proposed}`).sort(), [
    "new-default/src/lib.rs:3 rcgen::KeyPair::serialize_der ECDSA needs_validation",
    "src/lib.rs:3 rcgen::KeyPair::serialize_pem ECDSA needs_validation",
    "src/lib.rs:4 rcgen::KeyPair::serialize_der ECDSA needs_validation",
    "src/lib.rs:9 russh::keys::PublicKey::to_openssh unknown needs_validation",
    "src/lib.rs:11 russh::keys::PublicKey::to_openssh unknown needs_validation",
    "src/lib.rs:14 russh::keys::PublicKey::to_openssh unknown needs_validation",
    "src/lib.rs:21 russh::keys::PublicKey::to_openssh unknown needs_validation",
  ].sort());
  assert.ok(exports.filter((use: any) => use.api.startsWith("rcgen::")).every((use: any) => use.libraryDefault));
  assert.deepEqual(exports.filter((use: any) => use.api.startsWith("rcgen::")).map((use: any) =>
    `${use.file}:${use.parameters}:${use.key_bits}`).sort(), [
    "new-default/src/lib.rs:P-384:384",
    "src/lib.rs:P-256:256",
    "src/lib.rs:P-256:256",
  ]);
});
