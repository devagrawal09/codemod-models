import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { WEBAUTHN_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (webauthn 3.0.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("registration defaults to EdDSA first; ML-DSA is in the table and not the default", () => {
  const absent = ops("generate_registration_options").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.algorithm, "Ed25519");
  assert.equal(absent.note?.includes("ML-DSA"), true);
  assert.equal((WEBAUTHN_ALGS["ML_DSA_65"] as { family: string }).family, "ML-DSA");
  assert.equal((WEBAUTHN_ALGS["ECDSA_SHA_256"] as { parameters: string }).parameters, "P-256");
  assert.deepEqual(ops("verify_authentication_response").algorithm![0], { fromKey: true });
});
