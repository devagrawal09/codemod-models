import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { FIDO2_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (fido2 2.2.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("server offers ES256 first; ML-DSA is a verify class; PIN agreement is P-256", () => {
  const offered = ops("server.Fido2Server");
  assert.equal(offered.note?.includes("ES256 first"), true);
  assert.equal(offered.note?.includes("ML-DSA"), true);
  const es = ops("cose.ES256().verify").algorithm![0]!;
  assert.ok("fixed" in es);
  assert.equal(es.fixed.parameters, "P-256");
  assert.equal((FIDO2_ALGS["MLDSA65"] as { family: string }).family, "ML-DSA");
  assert.equal(ops("ctap2.pin.PinProtocolV1().encapsulate").algorithm![0] && "fixed" in ops("ctap2.pin.PinProtocolV1().encapsulate").algorithm![0]!, true);
  assert.equal(ops("cose.CoseKey.parse").note?.includes("no default"), true);
});
