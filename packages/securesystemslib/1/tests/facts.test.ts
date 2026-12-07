import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { SS_LIB_SCHEMES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (securesystemslib 1.6.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("rsa 3072 PSS, ecdsa P-256, mldsa-65 defaults", () => {
  const rsa = ops("signer.CryptoSigner.generate_rsa").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in rsa);
  assert.equal(rsa.default.key_bits, 3072);
  const ec = ops("signer.CryptoSigner.generate_ecdsa").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in ec);
  assert.equal(ec.default.parameters, "P-256");
  const pq = ops("signer.CryptoSigner.generate_mldsa").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in pq);
  assert.equal(pq.default.algorithm, "ML-DSA-65");
  assert.equal((SS_LIB_SCHEMES["ml-dsa-87/1"] as { family: string }).family, "ML-DSA");
});
