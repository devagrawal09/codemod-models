import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("withAuth and authkitProxy are covered (authkit-nextjs 4.6.4)", () => {
  const [facts] = model().security();
  const byApi = new Map((facts!.crypto ?? []).map((op) => [op.api, op]));
  assert.equal(byApi.get("authkitProxy")!.operation, "jwt-verify");
  assert.equal(byApi.get("switchToOrganization")!.operation, "jwt-verify");
  assert.equal(byApi.get("withAuth")!.scope, "symmetric");
  assert.match(byApi.get("withAuth")!.note!, /decodeJwt/);
  const allow = byApi.get("authkitProxy")!.algorithm![0]!;
  assert.ok("fixed" in allow);
  assert.match(allow.fixed.parameters!, /RS256, ES256, ES384, ES512, EdDSA/);
});
