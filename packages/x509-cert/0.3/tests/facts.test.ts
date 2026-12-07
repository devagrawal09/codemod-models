import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("builders sign with arg zero; CSR finalize itself does not sign", () => {
  const ops = new Map(model().security()[0].crypto!.map((op) => [op.api, op]));
  assert.equal(ops.get("CertificateBuilder().build_with_rng")!.key, 0);
  assert.equal(ops.get("request::RequestBuilder().build")!.key, 0);
  assert.ok(!ops.has("request::RequestBuilder().finalize"));
});
