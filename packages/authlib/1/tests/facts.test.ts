import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { AUTHLIB_ALGS, AUTHLIB_CURVES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (authlib 1.9.11)", () => {
  const surface = json("surface.json");
  // The source defines the exported `jwt` value as a JsonWebToken. The static surface
  // records the value and class separately, not the methods on that instance.
  assert.ok(surface.names.includes("jose.jwt"));
  const names = [...surface.names, ...surface.methods.JsonWebToken.map((method: string) => `jose.jwt.${method}`)];
  assert.deepEqual(checkSurface(facts!, { ...surface, names }), []);
  for (const method of ["encode", "decode"]) {
    assert.deepEqual(ops(`jose.jwt.${method}`).algorithm, ops(`jose.JsonWebToken().${method}`).algorithm);
  }
});

test("keygen defaults: RSA 2048, EC P-256, OKP Ed25519; encode has no default alg", () => {
  const rsa = ops("jose.RSAKey.generate_key").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in rsa && rsa.default !== "symmetric");
  assert.equal(rsa.default.key_bits, 2048);
  const ec = ops("jose.ECKey.generate_key").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in ec && ec.default !== "symmetric");
  assert.equal(ec.default.parameters, "P-256");
  const okp = ops("jose.OKPKey.generate_key").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in okp && okp.default !== "symmetric");
  assert.equal(okp.default.algorithm, "Ed25519");
  assert.equal(ops("jose.JsonWebToken().encode").algorithm!.some((rule) => "absent" in rule), false);
  assert.equal(ops("jose.JsonWebKey.generate_key").note?.includes("no default"), true);
});

test("client JWT defaults: HS256 for the secret, RS256 for the private key; no post-quantum alg", () => {
  const hs = ops("oauth2.rfc7523.assertion.client_secret_jwt_sign").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in hs);
  assert.equal(hs.default, "symmetric");
  const rs = ops("oauth2.rfc7523.assertion.private_key_jwt_sign").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in rs && rs.default !== "symmetric");
  assert.equal(rs.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  const id = ops("oidc.core.grants.util.generate_id_token").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in id && id.default !== "symmetric");
  assert.equal(id.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal("ML-DSA-65" in AUTHLIB_ALGS, false);
  assert.equal((AUTHLIB_CURVES["P-521"] as { key_bits: number }).key_bits, 521);
  assert.ok(facts!.guards!.some((guard) => guard.api === "jose.JsonWebToken().decode"));
});
