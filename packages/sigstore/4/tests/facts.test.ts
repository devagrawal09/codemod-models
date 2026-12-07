import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (sigstore 4.6.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("sign_artifact is ECDSA P-256 SHA-256", () => {
  const rule = ops("sign.Signer().sign_artifact").algorithm![0]!;
  assert.ok("fixed" in rule);
  assert.equal(rule.fixed.parameters, "P-256");
  assert.equal(JSON.stringify(facts).includes("ML-DSA"), false);
});
