import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (tlslite-ng 0.8.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("hashAndSign defaults to SHA-1; settings offer P-256 and mention ML-KEM; missing checker is unsafe", () => {
  const absent = ops("utils.rsakey.RSAKey().hashAndSign").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-1");
  assert.equal(ops("handshakesettings.HandshakeSettings").note?.includes("ML-KEM"), true);
  assert.equal(ops("handshakesettings.HandshakeSettings").note?.includes("secp256r1"), true);
  assert.equal(facts!.switches![0]!.unsafe, "absent");
});
