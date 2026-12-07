import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("optional credentials do not make invalid signatures acceptable", () => {
  const [fact] = model().security();
  assert.match(fact.guards![0].note!, /absent token.*not an invalid signature/);
  assert.match(fact.guards![0].note!, /onExpired/);
});
