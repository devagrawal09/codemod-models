import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { ECC_CURVES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (pycryptodomex 3.24.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("RSA, DSA and ElGamal generation take bits, with no default", () => {
  for (const api of ["PublicKey.RSA.generate", "PublicKey.DSA.generate", "PublicKey.ElGamal.generate"]) assert.deepEqual(ops(api).keySize, { arg: 0, option: "bits" }, api);
});

test("ECC.generate reads the curve keyword; 3.24 has no secp256k1 alias", () => {
  assert.deepEqual(ops("PublicKey.ECC.generate").algorithm, [{ from: { arg: -1, option: "curve" }, names: ECC_CURVES }]);
  assert.equal((ECC_CURVES["prime256v1"] as { parameters: string }).parameters, "P-256");
  assert.equal((ECC_CURVES["Ed25519"] as { family: string }).family, "EdDSA");
  assert.equal(ECC_CURVES["secp256k1"], undefined);
  assert.equal(Object.keys(ECC_CURVES).length, 40);
});

test("HPKE is classical; the module is Cryptodome, not Crypto", () => {
  assert.equal(ops("Protocol.HPKE.new").operation, "kem");
  assert.equal(facts!.library.modules[0], "Cryptodome");
  assert.equal(facts!.library.name, "pycryptodomex");
  assert.equal(facts!.crypto!.some((op) => op.api.includes("MLKEM")), false);
});
