import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { ECDSA_CURVES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (ecdsa 0.19.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("generate: the curve argument, else NIST192p (P-192)", () => {
  const rules = ops("SigningKey.generate").algorithm!;
  assert.deepEqual(rules[0], { from: { arg: 0, option: "curve" }, names: ECDSA_CURVES });
  const fallback = rules[1]!;
  assert.ok("absent" in fallback);
  assert.equal(fallback.default.parameters, "P-192");
  assert.equal(fallback.default.key_bits, 192);
  assert.equal((ECDSA_CURVES["Ed25519"] as { family: string }).family, "EdDSA");
  assert.equal((ECDSA_CURVES["NIST521p"] as { key_bits: number }).key_bits, 521);
  assert.equal(Object.keys(ECDSA_CURVES).length, 26);
});

test("sign reads the key; ECDH has no default curve", () => {
  assert.equal(ops("SigningKey().sign").operation, "sign");
  assert.equal(ops("keys.SigningKey().sign_deterministic").operation, "sign");
  assert.equal(ops("ECDH").note?.includes("no default curve"), true);
  assert.ok(facts!.guards!.some((guard) => guard.api === "VerifyingKey().verify"));
});
