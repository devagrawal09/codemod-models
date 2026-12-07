import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { ECC_CURVES, MLDSA_SETS, MLKEM_SETS, SLHDSA_SETS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (pycryptodome 4.7.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("RSA, DSA and ElGamal generation take the size at bits, with no default", () => {
  for (const api of ["PublicKey.RSA.generate", "PublicKey.DSA.generate", "PublicKey.ElGamal.generate"]) assert.deepEqual(ops(api).keySize, { arg: 0, option: "bits" }, api);
});

test("ECC.generate reads the curve keyword; every curve alias maps", () => {
  assert.deepEqual(ops("PublicKey.ECC.generate").algorithm, [{ from: { arg: -1, option: "curve" }, names: ECC_CURVES }]);
  assert.equal((ECC_CURVES["prime256v1"] as { parameters: string }).parameters, "P-256");
  assert.equal((ECC_CURVES["Ed25519"] as { family: string }).family, "EdDSA");
  assert.equal((ECC_CURVES["X25519"] as { family: string }).family, "X25519");
  assert.equal(Object.keys(ECC_CURVES).length, 44);
});

test("post-quantum keys read the param_set keyword", () => {
  assert.deepEqual(ops("PublicKey.MLKEM.generate").algorithm, [{ from: { arg: -1, option: "param_set" }, names: MLKEM_SETS }]);
  assert.equal((MLDSA_SETS["ML_DSA_65"] as { algorithm: string }).algorithm, "ML-DSA-65");
  assert.equal(Object.keys(SLHDSA_SETS).length, 18);
  assert.equal((SLHDSA_SETS["SLH_DSA_SHAKE_256f"] as { algorithm: string }).algorithm, "SLH-DSA-SHAKE-256f");
});

test("schemes: new(key) takes the key; sign and verify read the maker", () => {
  const made = ops("Signature.pkcs1_15.new");
  assert.deepEqual(made.key, { arg: 0, option: "rsa_key" });
  assert.deepEqual(ops("Signature.pkcs1_15.new().sign").algorithm!.map((r) => Object.keys(r)[0]), ["fromMaker", "fixed"]);
  assert.deepEqual(ops("Signature.DSS.new().verify").algorithm, [{ fromMaker: true }]);
  assert.equal(ops("Cipher.PKCS1_OAEP.new().encrypt").operation, "encrypt");
});

test("symmetric ciphers and hashes are out of scope", () => {
  for (const api of ["Cipher.AES.new", "Hash.SHA256.new", "Protocol.KDF.PBKDF2"]) assert.equal(ops(api).scope, "symmetric", api);
});
