import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("constructing a strategy is not an authentication check", () => {
  const [fact] = model().security();
  assert.ok(!fact.guards?.some((guard) => guard.api === "Strategy"));
  assert.equal(fact.crypto!.find((op) => op.api === "Strategy")!.operation, "other");
  assert.equal(fact.crypto!.find((op) => op.api === "Strategy().authenticate")!.operation, "jwt-verify");
});
