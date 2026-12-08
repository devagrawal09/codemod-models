import assert from "node:assert/strict";
import { test } from "node:test";
import { boto3, KEY_SPECS } from "../src/index.ts";

test("KMS service provenance is required and key specs retain their scope", () => {
  const [facts] = boto3().security();
  assert.deepEqual(Object.keys(facts!.results!), ["client", "Session().client", "session.Session().client"]);
  for (const factory of Object.keys(facts!.results!))
    assert.deepEqual(facts!.resultWhen![factory], { arg: { arg: 0, option: "service_name" }, equals: "kms" });
  assert.equal(facts!.crypto!.find((op) => op.api.endsWith(".get_public_key"))?.operation, "key-export");
  assert.equal(KEY_SPECS.HMAC_512, "symmetric");
  assert.equal(KEY_SPECS.SYMMETRIC_DEFAULT, "symmetric");
  assert.deepEqual(KEY_SPECS.ML_KEM_1024, { family: "ML-KEM", algorithm: "ML-KEM-1024", key_bits: null, parameters: "ML-KEM-1024", function: "key_exchange" });
});
