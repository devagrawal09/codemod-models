import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("11.1 JWT header inspection, JWK import and signature verification are distinct", () => {
  const [facts] = model().security();
  const ops = new Map(facts.crypto!.map((op) => [op.api, op]));
  assert.equal(facts.rust!.versions, "^11.1.0");
  assert.ok(!new RegExp(facts.rust!.notPublicKey!).test("jsonwebtoken::decode_header"));
  assert.equal(ops.get("decode_header")!.operation, "other");
  assert.equal(ops.get("decode_header")!.algorithm, undefined);
  assert.equal(ops.get("decode")!.operation, "jwt-verify");
  assert.equal(ops.get("decode")!.key, 1);
  assert.equal(ops.get("DecodingKey::from_jwk")!.operation, "key-import");
  assert.equal(ops.get("DecodingKey::from_jwk")!.key, 0);
  assert.deepEqual(ops.get("DecodingKey::from_jwk")!.algorithm, [{ fromKey: true }]);
});
