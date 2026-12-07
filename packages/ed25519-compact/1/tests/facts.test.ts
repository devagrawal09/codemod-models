import assert from "node:assert/strict";
import { test } from "node:test";
import { ed25519Compact } from "../src/index.ts";

test("ed25519-compact reports signing and verification with the message as the payload", () => {
  const [facts] = ed25519Compact().security();
  assert.ok(facts?.rust && facts.crypto);
  const method = (api: string) => facts.crypto?.find((op) => op.api === api);
  assert.deepEqual(facts.rust.asset, {
    family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature",
  });
  assert.equal(method("SecretKey().sign")?.operation, "sign");
  assert.equal(method("SecretKey().sign")?.payload, 0);
  assert.equal(method("PublicKey().verify")?.operation, "verify");
  assert.equal(method("PublicKey().verify")?.payload, 0);
  assert.equal(method("SecretKey().public_key")?.operation, "key-export");
  assert.deepEqual(facts.rust.returns?.["SecretKey::public_key"], { type: "PublicKey" });
});
