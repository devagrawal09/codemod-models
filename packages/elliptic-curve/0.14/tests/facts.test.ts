import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("the generic crate does not export hash2curve and ECDH generation needs getrandom", () => {
  const [facts] = model().security();
  assert.doesNotMatch(facts.rust!.notPublicKey!, /hash2curve/);
  assert.match(facts.crypto!.find((op) => op.api === "ecdh::EphemeralSecret::generate")!.note!, /ecdh and getrandom/);
});
