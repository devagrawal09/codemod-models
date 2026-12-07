import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { OQS_KEMS, OQS_SIGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (liboqs-python 0.16.0.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("ML-KEM-768 is post-quantum; an unnamed mechanism is still a liboqs algorithm", () => {
  const rules = ops("KeyEncapsulation").algorithm!;
  assert.equal((OQS_KEMS["ML-KEM-768"] as { family: string }).family, "ML-KEM");
  assert.equal((OQS_SIGS["Falcon-512"] as { family: string }).family, "FN-DSA");
  assert.equal((OQS_SIGS["ML-DSA-65"] as { family: string }).family, "ML-DSA");
  const fallback = rules[1]!;
  assert.ok("fixed" in fallback);
  assert.equal(fallback.fixed.family, "OQS");
  assert.equal(ops("Signature().sign").operation, "sign");
  assert.equal(facts!.library.modules[0], "oqs");
});
