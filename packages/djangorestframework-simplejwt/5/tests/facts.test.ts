import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import simpleJwt from "../src/index.ts";

const [facts] = simpleJwt().security();
const op = opsByApi(facts!);

test("all modeled names exist in the published SimpleJWT 5.5.1 sdist", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("the backend requires an algorithm and delegates only the allowed PyJWT algorithms", () => {
  const [rule] = op("backends.TokenBackend").algorithm!;
  assert.ok(rule && "from" in rule && typeof rule.names === "object");
  assert.deepEqual(rule.from, { arg: 0, option: "algorithm" });
  assert.deepEqual(Object.keys(rule.names).sort(), [
    "ES256", "ES256K", "ES384", "ES512", "ES521", "EdDSA", "HS256", "HS384", "HS512",
    "PS256", "PS384", "PS512", "RS256", "RS384", "RS512",
  ]);
  for (const name of ["HS256", "HS384", "HS512"]) assert.equal(rule.names[name], "symmetric");
});

test("PEM/JWKS preparation, signing and verifying use the backend algorithm", () => {
  const keyConfig = facts!.crypto!.find((fact) => fact.api === "backends.TokenBackend" && fact.operation === "key-import");
  assert.deepEqual(keyConfig?.whenArg, [
    { arg: 1, option: "signing_key" }, { arg: 2, option: "verifying_key" }, { arg: 5, option: "jwk_url" },
  ]);
  for (const [name, operation] of [["encode", "jwt-sign"], ["decode", "jwt-verify"], ["get_verifying_key", "key-import"]]) {
    const fact = op(`backends.TokenBackend().${name}`);
    assert.equal(fact.operation, operation);
    assert.deepEqual(fact.algorithm, [{ fromMaker: true, configuration: true }]);
  }
  assert.deepEqual(facts!.switches![0]!.arg, { arg: 1, option: "verify" });
});
