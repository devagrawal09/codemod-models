import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (M2Crypto 0.51.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("RSA.sign defaults to SHA-256; gen_key has no default size", () => {
  const absent = ops("RSA.RSA().sign").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal(ops("RSA.gen_key").note?.includes("no default"), true);
  assert.equal(ops("EC.gen_params").note?.includes("no default curve"), true);
  assert.equal(facts!.switches![0]!.unsafe[0], 0);
  assert.equal(JSON.stringify(facts).includes("ML-DSA"), false);
});
