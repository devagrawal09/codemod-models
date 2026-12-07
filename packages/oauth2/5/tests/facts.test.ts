import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("S256 hashes the encoded verifier, not its underlying random bytes", () => {
  assert.match(model().security()[0].crypto![0].note!, /SHA-256 of the base64url verifier string/);
});
