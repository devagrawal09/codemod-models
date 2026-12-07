import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);
const fixedOf = (api: string) => {
  const rule = ops(api).algorithm![0]!;
  assert.ok("fixed" in rule, api);
  return rule.fixed;
};

test("every Api path, declared type and inert name is in the published package's surface (PyNaCl 1.6.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("signing is Ed25519; public boxes are X25519", () => {
  assert.equal(facts!.results?.["signing.SigningKey.generate"], "signing.SigningKey()");
  assert.equal(fixedOf("signing.SigningKey.generate().sign").algorithm, "Ed25519");
  assert.equal(fixedOf("signing.VerifyKey().verify").algorithm, "Ed25519");
  assert.equal(fixedOf("public.PrivateKey.generate").family, "X25519");
  assert.equal(fixedOf("public.Box().encrypt").family, "X25519");
  assert.equal(fixedOf("bindings.crypto_sign").algorithm, "Ed25519");
  assert.equal(fixedOf("bindings.crypto_box_seal").family, "X25519");
});

test("secret boxes, hashes and pwhash are out of scope", () => {
  for (const api of ["secret.SecretBox", "hash.sha256", "pwhash.argon2id.str"]) assert.equal(ops(api).scope, "symmetric", api);
});
