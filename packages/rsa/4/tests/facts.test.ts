import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { RSA_HASHES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (rsa 4.9.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("newkeys requires nbits; the exponent default is not a size", () => {
  assert.deepEqual(ops("newkeys").keySize, { arg: 0, option: "nbits" });
  assert.equal(ops("newkeys").operation, "keygen");
  assert.equal(ops("key.newkeys").operation, "keygen");
});

test("sign reads hash_method; there is no default hash", () => {
  const rules = ops("sign").algorithm!;
  assert.deepEqual(rules[0], { from: { arg: 2, option: "hash_method" }, names: RSA_HASHES });
  assert.equal(rules.some((rule) => "absent" in rule), false);
  assert.equal(RSA_HASHES["SHA-256"] && (RSA_HASHES["SHA-1"] as { algorithm: string }).algorithm, "RSASSA-PKCS1-v1_5 with SHA-1");
  assert.equal(Object.keys(RSA_HASHES).length, 9);
});

test("encrypt and decrypt are PKCS#1 v1.5", () => {
  assert.equal(ops("encrypt").operation, "encrypt");
  assert.equal((ops("decrypt").algorithm![0] as { fixed: { algorithm: string } }).fixed.algorithm, "RSAES-PKCS1-v1_5");
  assert.ok(facts!.guards!.some((guard) => guard.api === "verify"));
});
