import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("parse is key material; a certificate tag is a certificate; encode is not", () => {
  const [facts] = model().security();
  const byApi = new Map((facts!.crypto ?? []).map((op) => [op.api, op]));
  assert.equal(byApi.get("parse")!.operation, "key-import");
  assert.equal(byApi.get("parse_many")!.operation, "key-import");
  assert.equal(byApi.get("encode")!.scope, "symmetric");
  const tags = facts!.rust!.constants ?? [];
  assert.equal(tags.find((item) => item.pattern === "RSA PRIVATE KEY")!.asset.family, "RSA");
  const ec = tags.find((item) => item.pattern === "EC PRIVATE KEY")!.asset;
  assert.deepEqual(ec, { family: "unknown", algorithm: "EC private key", key_bits: null, function: "other" });
  assert.equal(tags.find((item) => item.pattern === "CERTIFICATE")!.asset.algorithm, "X.509 certificate");
  assert.match(facts!.rust!.notPublicKey!, /encode/);
});
