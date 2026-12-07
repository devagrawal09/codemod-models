import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("generic ECDSA does not fix a curve or list private test data as an API", () => {
  const rust = model().security()[0].rust!;
  assert.doesNotMatch(rust.notPublicKey!, /test_vectors/);
  assert.equal(rust.constants![0].asset.key_bits, null);
  assert.match(rust.constants![0].note!, /SignatureWithOid/);
});
