import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { SIGNXML_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (signxml 5.4.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("XMLSigner defaults to RSA-SHA256; ML-DSA is in the table and not the default", () => {
  const absent = ops("XMLSigner").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal((SIGNXML_ALGS["ML_DSA_65"] as { family: string }).family, "ML-DSA");
  assert.ok(facts!.guards!.some((guard) => guard.api === "XMLVerifier().verify"));
});
