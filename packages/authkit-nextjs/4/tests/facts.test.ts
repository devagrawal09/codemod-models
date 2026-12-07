import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("4.6.4 verification paths retain the allow-list", () => {
  const [facts] = model().security();
  const byApi = new Map((facts!.crypto ?? []).map((op) => [op.api, op]));
  assert.equal(byApi.get("authkitProxy")!.operation, "jwt-verify");
  assert.equal(byApi.get("switchToOrganization")!.operation, "jwt-verify");
  const allow = byApi.get("authkitProxy")!.algorithm![0]!;
  assert.ok("fixed" in allow);
  assert.match(allow.fixed.parameters!, /RS256, ES256, ES384, ES512, EdDSA/);
});

test("withAuth is not JWT verification (4.3.0 and 4.6.4)", () => {
  const [facts] = model().security();
  const withAuth = facts!.crypto!.filter((op) => op.api === "withAuth");
  assert.deepEqual(withAuth.map(({ operation, scope, algorithm }) => [operation, scope, algorithm]), [
    ["other", "symmetric", undefined],
  ]);
  assert.match(withAuth[0]!.note!, /decodeJwt.*does not verify.*4\.3\.0/);
});
