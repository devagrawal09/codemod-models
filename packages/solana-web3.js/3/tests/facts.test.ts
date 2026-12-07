import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("both transaction types sign with Ed25519; legacy serialization can skip verification", () => {
  const ops = new Map(model().security()[0].crypto!.map((op) => [op.api, op]));
  for (const api of ["Transaction().sign", "Transaction().partialSign", "Transaction().verifySignatures", "VersionedTransaction().sign"]) {
    assert.deepEqual(ops.get(api)!.algorithm, [{
      fixed: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
    }]);
  }
  assert.match(ops.get("Transaction().serialize")!.note!, /verifySignatures: false/);
});
