import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { PYJWT_ALGORITHMS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard, switch and inert name is in the published package's surface (PyJWT 2.15.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("encode: the alg header wins, then algorithm; with neither the default is HS256 (out of scope)", () => {
  const rules = ops("encode").algorithm!;
  assert.deepEqual(rules[0], { from: { arg: 3, option: ["headers", "alg"] }, names: PYJWT_ALGORITHMS });
  assert.deepEqual(rules[1], { from: { arg: 2, option: "algorithm" }, names: PYJWT_ALGORITHMS });
  const fallback = rules[2]!;
  assert.ok("absent" in fallback);
  assert.equal(fallback.default, "symmetric");
  assert.deepEqual(ops("encode").key, { arg: 1, option: "key" });
  assert.equal(ops("PyJWT().encode").operation, "jwt-sign");
});

test("decode reads the algorithms allow-list, then the key", () => {
  for (const api of ["decode", "decode_complete", "PyJWT().decode", "api_jws.PyJWS().decode"]) {
    const op = ops(api);
    assert.equal(op.operation, "jwt-verify", api);
    assert.deepEqual(op.algorithm, [{ from: { arg: 2, option: "algorithms" }, names: PYJWT_ALGORITHMS, list: true }, { fromKey: true }], api);
  }
  assert.ok(facts!.guards!.some((guard) => guard.api === "decode" && guard.as === "check"));
});

test("verify_signature False is the unsafe switch", () => {
  const sw = facts!.switches!.find((s) => s.api === "decode")!;
  assert.deepEqual(sw.arg, { arg: 3, option: ["options", "verify_signature"] });
  assert.deepEqual(sw.unsafe, [false]);
});

test("the algorithm table is PyJWT's own: ES521 is P-521, HS256 and none are out of scope", () => {
  assert.equal((PYJWT_ALGORITHMS["ES521"] as { parameters: string }).parameters, "P-521");
  assert.equal(PYJWT_ALGORITHMS["HS256"], "symmetric");
  assert.equal(PYJWT_ALGORITHMS["none"], "symmetric");
  assert.equal(Object.keys(PYJWT_ALGORITHMS).length, 16);
});
