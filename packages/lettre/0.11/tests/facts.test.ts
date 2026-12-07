import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("Ed25519 DKIM import is base64, not raw key bytes or PEM", () => {
  const ed = model().security()[0].rust!.constants!.find((item) => item.asset.family === "EdDSA")!;
  assert.match(ed.note!, /base64 of a 32-byte private key/);
});
