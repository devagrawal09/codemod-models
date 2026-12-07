import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard, switch and inert name is in the published package's surface (google-auth 2.63.3)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("RSASigner and RSAVerifier are RS256; the key decides the size", () => {
  const rule = ops("auth.crypt.RSASigner.from_string").algorithm![0]!;
  assert.ok("fixed" in rule && rule.fixed.algorithm === "RSASSA-PKCS1-v1_5 with SHA-256" && rule.fixed.key_bits === null);
  assert.deepEqual(ops("auth.crypt.RSASigner.from_string().sign").algorithm!.map((r) => Object.keys(r)[0]), ["fromMaker", "fixed"]);
  assert.equal(ops("auth.crypt.RSAVerifier.from_string().verify").operation, "verify");
});

test("EsSigner: the curve decides between ES256 and ES384", () => {
  const rule = ops("auth.crypt.EsSigner.from_service_account_info").algorithm![0]!;
  assert.ok("fixed" in rule && rule.fixed.family === "ECDSA" && rule.fixed.key_bits === null);
});

test("verify_signature defaults to the RSA verifier", () => {
  const rule = ops("auth.crypt.verify_signature").algorithm![0]!;
  assert.ok("absent" in rule);
  assert.deepEqual(rule.absent, [{ arg: 3, option: "verifier_cls" }]);
  assert.ok(typeof rule.default === "object" && rule.default.family === "RSA");
});

test("jwt.encode takes the signer's algorithm; decode verifies unless verify=False", () => {
  assert.deepEqual(ops("auth.jwt.encode").key, { arg: 0, option: "signer" });
  assert.deepEqual(facts!.switches![0], { api: "auth.jwt.decode", arg: { arg: 2, option: "verify" }, concern: "jwt-verify", unsafe: [false], note: facts!.switches![0]!.note });
  assert.ok(facts!.guards!.some((g) => g.api === "oauth2.id_token.verify_oauth2_token"));
});

test("IAM signing is managed: the key is held by Google", () => {
  assert.ok(ops("auth.impersonated_credentials.Credentials().sign_bytes").managed);
  assert.ok(ops("auth.iam.Signer().sign").managed);
  assert.equal(ops("oauth2.service_account.Credentials.from_service_account_file().sign_bytes").managed, undefined);
});
