import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("claim-only processors are distinct from the APIs that verify JWT signatures", () => {
  const ops = new Map(model().security()[0].crypto!.map((op) => [op.api, op]));
  const verified = Array.from(ops.values()).filter((op) => op.operation === "jwt-verify").map((op) => op.api);
  assert.deepEqual(verified, [
    "validateApplicationLevelSignature", "validateJwtAuthResponse", "validateDetachedSignatureResponse",
    "validateCodeIdTokenResponse", "validateJwtAccessToken",
  ]);
  assert.match(ops.get("processUserInfoResponse")!.note!, /no fallback/);
  assert.match(ops.get("processIntrospectionResponse")!.note!, /else RS256/);
  assert.equal(ops.get("PrivateKeyJwt")!.operation, "other");
  assert.equal(ops.get("DPoP")!.operation, "other");
});

test("generateKeyPair names only signing algorithms and defaults RSA modulus to 2048", () => {
  const [fact] = model().security();
  const [names, fallback] = fact.crypto!.find((op) => op.api === "generateKeyPair")!.algorithm!;
  assert.ok("names" in names && typeof names.names === "object");
  assert.ok(!("HS256" in names.names) && !("RSA-OAEP" in names.names));
  assert.deepEqual(names.names.EdDSA, names.names.Ed25519);
  assert.ok("default" in fallback && fallback.default !== "symmetric");
  assert.equal(fallback.default.key_bits, 2048);
});
