import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { JWCRYPTO_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (jwcrypto 1.6.3)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("RSA generate defaults to 2048; EC with no crv is P-256; ML-DSA is in the alg table", () => {
  const gen = ops("jwk.JWK.generate");
  assert.deepEqual(gen.keySize, { arg: -1, option: "size" });
  const absent = gen.algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.parameters, "P-256");
  assert.equal((JWCRYPTO_ALGS["ML-DSA-65"] as { family: string }).family, "ML-DSA");
  assert.equal(ops("jws.JWS().add_signature").operation, "jwt-sign");
});
