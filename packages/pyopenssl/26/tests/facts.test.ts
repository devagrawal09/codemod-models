import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { KEY_TYPES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, switch and inert name is in the published package's surface (pyOpenSSL 26.5.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("generate_key reads the type constant and the bits", () => {
  const op = ops("crypto.PKey().generate_key");
  assert.deepEqual(op.algorithm, [{ from: { arg: 0, option: "type" }, names: KEY_TYPES }]);
  assert.deepEqual(op.keySize, { arg: 1, option: "bits" });
  assert.deepEqual(Object.keys(KEY_TYPES), ["TYPE_RSA", "TYPE_DSA"]);
});

test("TLS is negotiated, and VERIFY_NONE is the unsafe switch", () => {
  assert.equal(ops("SSL.Context").operation, "tls-config");
  assert.deepEqual(facts!.switches![0]!.unsafe, ["VERIFY_NONE"]);
});

test("certificates and loaded keys: the data decides", () => {
  assert.deepEqual(ops("crypto.load_privatekey").algorithm, [{ fromKey: true }]);
  assert.deepEqual(ops("crypto.X509().sign").key, { arg: 0, option: "pkey" });
});
