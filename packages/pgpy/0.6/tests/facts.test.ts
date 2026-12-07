import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { PGPY_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (PGPy 0.6.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("new has no default; sign notes SHA256; passphrase encrypt defaults to AES256", () => {
  assert.equal(ops("pgp.PGPKey.new").algorithm!.some((rule) => "absent" in rule), false);
  assert.equal(ops("pgp.PGPKey.new").note?.includes("no default"), true);
  assert.equal(ops("PGPKey().sign").note?.includes("SHA256"), true);
  const enc = ops("PGPMessage().encrypt").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in enc);
  assert.equal(enc.default, "symmetric");
  assert.equal(enc.note?.includes("AES256"), true);
  assert.equal((PGPY_ALGS["EdDSA"] as { algorithm: string }).algorithm, "Ed25519");
  assert.equal(JSON.stringify(PGPY_ALGS).includes("ML-DSA"), false);
});
