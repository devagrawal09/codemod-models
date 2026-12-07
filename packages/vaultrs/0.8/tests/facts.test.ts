import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("PKI returns the leaf private key; Transit service keys may be exportable", () => {
  const ops = model().security()[0].crypto!;
  assert.match(ops.find((op) => op.api === "pki::cert::generate")!.note!, /response includes the generated leaf private key/);
  assert.match(ops.find((op) => op.api === "transit::data::sign")!.note!, /can be configured as exportable/);
});
