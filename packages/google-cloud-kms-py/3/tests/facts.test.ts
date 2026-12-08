import assert from "node:assert/strict";
import { test } from "node:test";
import { googleCloudKmsPy, KEY_ALGORITHMS } from "../src/index.ts";

test("KMS proto enum numbers agree with the named algorithms", () => {
  assert.deepEqual(KEY_ALGORITHMS["3"], { family: "RSA", algorithm: "RSASSA-PSS with SHA-256", key_bits: 3072, function: "signature" });
  assert.equal(KEY_ALGORITHMS["56"], KEY_ALGORITHMS.PQ_SIGN_ML_DSA_65);
  assert.equal(KEY_ALGORITHMS["47"], KEY_ALGORITHMS.ML_KEM_768);
  assert.equal(KEY_ALGORITHMS["32"], "symmetric");
  assert.equal(KEY_ALGORITHMS["19"], "symmetric");
  const [facts] = googleCloudKmsPy().security();
  assert.ok(facts!.crypto!.some(({ api }) => api === "cloud.kms_v1.KeyManagementServiceAsyncClient().asymmetric_sign"));
  assert.ok(!facts!.crypto!.some(({ api }) => /asymmetric_(encrypt|verify)$/.test(api)));
});
