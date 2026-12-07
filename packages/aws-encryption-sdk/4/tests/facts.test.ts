import assert from "node:assert/strict";
import { test } from "node:test";
import { awsEncryptionSdk, WRAPPING_ALGORITHMS } from "../src/index.ts";

test("RSA wrapping and keyring factories are distinct from AES and generic KMS", () => {
  assert.equal(WRAPPING_ALGORITHMS.AES_256_GCM_IV12_TAG16_NO_PADDING, "symmetric");
  assert.deepEqual(WRAPPING_ALGORITHMS.RSA_OAEP_SHA512_MGF1, { family: "RSA", algorithm: "RSA-OAEP with SHA-512", key_bits: null, function: "public_key_encryption" });
  const [facts] = awsEncryptionSdk().security();
  const keyrings = facts!.crypto!.filter(({ api }) => api.endsWith("_rsa_keyring"));
  assert.equal(keyrings.length, 4);
  assert.ok(keyrings.every(({ operation }) => operation === "key-import"));
  assert.ok(!facts!.crypto!.some(({ api }) => api.endsWith(".create_aws_kms_keyring")));
});
