import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (eth-keys 0.8.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("sign_msg and ecdsa_sign are secp256k1", () => {
  const asset = (ops("datatypes.PrivateKey().sign_msg").algorithm![0] as { fixed: { parameters: string; key_bits: number } }).fixed;
  assert.equal(asset.parameters, "secp256k1");
  assert.equal(asset.key_bits, 256);
  assert.equal(ops("KeyAPI().ecdsa_sign").operation, "sign");
  assert.equal(ops("KeyAPI.PrivateKey").operation, "key-import");
  assert.equal(facts!.library.modules[0], "eth_keys");
});
