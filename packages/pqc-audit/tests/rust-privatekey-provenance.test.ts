import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust SSH exports follow a declared Russh Vec element through a loop or iterator", { skip: !CLI && "set CODEMOD_BIN" }, () => {
  const out = run("../workflow.ts", "fixtures/rust-privatekey-provenance", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const exports = out.observations.rustUses.filter((use: any) => use.operation === "key-export");
  assert.deepEqual(exports.map((use: any) =>
    [use.file, use.line, use.api, use.protocol, use.family, use.proposed]), [
    ["src/client.rs", 8, "russh::keys::PublicKey::to_openssh", "SSH", "unknown", "needs_validation"],
    ["src/client.rs", 15, "russh::keys::PublicKey::to_openssh", "SSH", "unknown", "needs_validation"],
  ]);
  assert.ok(exports.every((use: any) => use.typeEvidence.probes.producer === "src/keys.rs:3"));
});
