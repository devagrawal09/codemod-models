import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (eth-account 0.14.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("create and sign are secp256k1", () => {
  const created = ops("Account.create").algorithm![0]!;
  assert.ok("fixed" in created);
  assert.equal(created.fixed.parameters, "secp256k1");
  assert.equal(ops("Account.sign_message").operation, "sign");
  assert.equal(JSON.stringify(facts).includes("ML-DSA"), false);
});
