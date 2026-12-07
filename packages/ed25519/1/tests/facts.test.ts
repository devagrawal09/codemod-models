import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (ed25519 1.5)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("create_keypair and sign are Ed25519, 256 bits, no other curve", () => {
  const asset = (ops("create_keypair").algorithm![0] as { fixed: { family: string; key_bits: number } }).fixed;
  assert.equal(asset.family, "EdDSA");
  assert.equal(asset.key_bits, 256);
  assert.equal(ops("SigningKey().sign").operation, "sign");
  assert.equal(ops("keys.VerifyingKey().verify").operation, "verify");
  assert.ok(facts!.guards!.some((guard) => guard.api === "VerifyingKey().verify"));
});
