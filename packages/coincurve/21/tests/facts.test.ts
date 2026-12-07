import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (coincurve 21.0.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("PrivateKey is secp256k1; sign defaults are recorded as the fixed algorithm", () => {
  const asset = (ops("PrivateKey").algorithm![0] as { fixed: { parameters: string; key_bits: number } }).fixed;
  assert.equal(asset.parameters, "secp256k1");
  assert.equal(asset.key_bits, 256);
  assert.equal(ops("PrivateKey().sign").operation, "sign");
  assert.equal(ops("keys.PrivateKey().ecdh").operation, "key-agreement");
  assert.equal((ops("PrivateKey().sign_schnorr").algorithm![0] as { fixed: { algorithm: string } }).fixed.algorithm, "BIP340 Schnorr secp256k1");
});
