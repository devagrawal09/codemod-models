import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, guard, switch and inert name is in the published package's surface (python-jose 3.5.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("jwt.encode and jws.sign: the algorithm argument, else HS256 (out of scope)", () => {
  const encode = ops("jwt.encode").algorithm!;
  assert.deepEqual(encode[0], { from: { arg: 2, option: "algorithm" }, names: "jwa" });
  assert.ok("absent" in encode[1]! && encode[1].default === "symmetric");
  assert.deepEqual(ops("jws.sign").algorithm![0], { from: { arg: 3, option: "algorithm" }, names: "jwa" });
});

test("decode and verify read the allow-list, are checks, and have off switches", () => {
  assert.deepEqual(ops("jwt.decode").algorithm![0], { from: { arg: 2, option: "algorithms" }, names: "jwa", list: true });
  assert.deepEqual(facts!.guards!.map((g) => g.api), ["jwt.decode", "jws.verify"]);
  assert.deepEqual(facts!.switches!.map((s) => s.arg), [{ arg: 3, option: ["options", "verify_signature"] }, { arg: 3, option: "verify" }]);
});

test("jwe.encrypt defaults to dir", () => {
  const rules = ops("jwe.encrypt").algorithm!;
  assert.ok("absent" in rules[1]! && rules[1].default === "symmetric");
});
