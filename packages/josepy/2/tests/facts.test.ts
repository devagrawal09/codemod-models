import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { JOSEPY_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (josepy 2.3.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("sign requires alg; ES256 is P-256; no ML-DSA", () => {
  assert.deepEqual(ops("jws.JWS.sign").algorithm, [{ from: { arg: 2, option: "alg" }, names: JOSEPY_ALGS }]);
  assert.equal((JOSEPY_ALGS["ES256"] as { parameters: string }).parameters, "P-256");
  assert.equal(JOSEPY_ALGS["ML-DSA-44"], undefined);
  assert.equal(ops("jws.JWS.sign").algorithm!.some((rule) => "absent" in rule), false);
});
