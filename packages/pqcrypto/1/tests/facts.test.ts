import assert from "node:assert/strict";
import { test } from "node:test";
import { json, opsByApi } from "./harness.ts";
import model, { PQCRYPTO_KEMS, PQCRYPTO_SIGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);
const surface = json("surface.json");

test("the static surface is kem, sign and the two exports; algorithm submodules are created at import", () => {
  assert.deepEqual(surface.names.filter((name: string) => !name.includes(".")), ["HashAlgorithm", "InvalidSignatureError", "kem", "sign"]);
  for (const name of facts!.inert ?? []) assert.ok(surface.names.includes(name), name);
});

test("ml_kem_768 and ml_dsa_44 are fixed post-quantum parameter sets", () => {
  assert.equal((PQCRYPTO_KEMS["ml_kem_768"] as { family: string }).family, "ML-KEM");
  assert.equal((PQCRYPTO_SIGS["ml_dsa_44"] as { algorithm: string }).algorithm, "ML-DSA-44");
  assert.equal((PQCRYPTO_KEMS["sntrup_761"] as { family: string }).family, "NTRU-Prime");
  assert.equal((PQCRYPTO_KEMS["hqc_128"] as { family: string }).family, "HQC");
  assert.equal((PQCRYPTO_SIGS["slh_dsa_shake_256f"] as { family: string }).family, "SLH-DSA");
  assert.equal(ops("kem.ml_kem_768.keygen").operation, "keygen");
  assert.equal(ops("sign.ml_dsa_65.sign").operation, "sign");
  assert.equal(Object.keys(PQCRYPTO_KEMS).length, 22);
  assert.equal(Object.keys(PQCRYPTO_SIGS).length, 15);
});
