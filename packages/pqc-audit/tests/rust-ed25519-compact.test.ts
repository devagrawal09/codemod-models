import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const fixture = "fixtures/rust-ed25519-compact";
const source = readFileSync(new URL(`${fixture}/src/lib.rs`, import.meta.url), "utf8").split("\n");
const line = (needle: string) => {
  const index = source.findIndex((text) => text.trim() === needle);
  assert.notEqual(index, -1, needle);
  return index + 1;
};
const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";
let cached: any;
const scan = () => cached ??= run("../workflow.ts", fixture, { output: "full" });

test("ed25519-compact resolves inherent operations on a typed field in a trait impl", { skip }, () => {
  const out = scan();
  assert.deepEqual(out.coverage.failures.rust, []);
  const uses = out.observations.rustUses;
  const at = (needle: string, method: string | null, api: string, operation: string) => {
    const hits = uses.filter((use: any) => use.file === "src/lib.rs" && use.line === line(needle) && use.method === method);
    assert.equal(hits.length, 1, api);
    const hit = hits[0];
    assert.deepEqual([hit.api, hit.operation, hit.family, hit.algorithm, hit.key_bits, hit.proposed], [
      `ed25519_compact::${api}`, operation, "EdDSA", "Ed25519", 256, "confirmable",
    ]);
    assert.equal(hit.typeEvidence.crate, "ed25519_compact");
  };
  at("self.signing_key.public_key()", "public_key", "SecretKey::public_key", "key-export");
  at("self.signing_key.sign(message, None)", "sign", "SecretKey::sign", "sign");
  at("key.public_key().verify(msg, sig).is_ok()", "verify", "PublicKey::verify", "verify");
  at("let keys = ed25519_compact::KeyPair::from_seed(seed);", null, "KeyPair::from_seed", "keygen");
  at("Some(keys.sk.sign(msg, None))", "sign", "SecretKey::sign", "sign");
});

test("local lookalikes and a SEC1 coordinate container are not key operations", { skip }, () => {
  const uses = scan().observations.rustUses.filter((use: any) => use.file === "src/lib.rs");
  for (const needle of [
    "self.signing_key.public_key() // Local public_key lookalike.",
    "self.signing_key.sign(message, None) // Local sign lookalike.",
    "let point = p256::Sec1Point::from_affine_coordinates(x, y, false);",
    "let seed = ed25519_compact::Seed::from_slice(seed_bytes).ok()?;",
  ]) {
    assert.ok(!uses.some((use: any) => use.line === line(needle)), needle);
  }
  assert.ok(uses.some((use: any) => use.line === line("p256::PublicKey::from_sec1_bytes(point.as_bytes()).ok()")
    && use.api === "p256::PublicKey::from_sec1_bytes" && use.operation === "key-import"));
});
