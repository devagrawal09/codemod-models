import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust workspace APIs use resolved Cargo and module identity, not locally matching names", { skip: CLI ? false : "set CODEMOD_BIN" }, () => {
  const out = run("../workflow.ts", "fixtures/rust-workspace-model", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const uses = out.observations.rustUses.filter((use: any) => use.api.startsWith("opensk::"));
  assert.deepEqual(uses.map((use: any) => `${use.file}:${use.line} ${use.api} ${use.operation}`).sort(), [
    "credential/src/lib.rs:20 opensk::api::private_key::PrivateKey::new_ecdsa keygen",
    "credential/src/lib.rs:21 opensk::api::private_key::PrivateKey::sign_and_encode sign",
    "credential/src/api/mod.rs:5 opensk::api::private_key::PrivateKey::from_cbor key-import",
    "credential/src/api/mod.rs:6 opensk::api::private_key::PrivateKey::to_cbor key-export",
    "credential/src/api/mod.rs:7 opensk::ctap::data_formats::CoseKey::try_from key-import",
    "credential/src/api/mod.rs:8 opensk::ctap::data_formats::CoseKey::try_into_ecdh_public_key key-import",
    "lookalike/src/lib.rs:24 opensk::api::private_key::PrivateKey::new_ecdsa keygen",
    "lookalike/src/lib.rs:25 opensk::api::private_key::PrivateKey::sign_and_encode sign",
  ].sort());
  assert.ok(uses.every((use: any) => /resolved workspace|modeled return/.test(use.typeEvidence.how)));
  assert.ok(uses.every((use: any) => use.protocol === null || typeof use.protocol === "string"));
});
