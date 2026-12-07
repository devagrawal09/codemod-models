import assert from "node:assert/strict";
import { test } from "node:test";
import { awsSdkKms } from "../src/index.ts";

test("AWS uses the fluent key spec and algorithm, not the key id", () => {
  const [model] = awsSdkKms().security();
  assert.equal(model.rust?.crate, "aws_sdk_kms");
  const op = (method: string) => model.crypto?.find((x) => x.api === `Client().${method}`);
  const create = op("create_key")?.rustAlgorithm;
  assert.deepEqual(create?.names.Rsa3072, { family: "RSA", algorithm: "RSA", key_bits: 3072 });
  assert.equal(create?.names.Hmac256, "symmetric");
  assert.equal(create?.names.SymmetricDefault, "symmetric");
  assert.equal(create?.names.MlDsa65 !== "symmetric" && create?.names.MlDsa65?.family, "ML-DSA");
  assert.equal(create?.names.MlKem768 !== "symmetric" && create?.names.MlKem768?.family, "ML-KEM");
  assert.equal(op("get_public_key")?.operation, "key-export");
  assert.equal(op("verify_mac")?.scope, "symmetric");
  assert.equal(op("encrypt")?.rustAlgorithm?.defaultOnSend, "symmetric");
  assert.equal(op("verify")?.rustAlgorithm?.enums[0], "SigningAlgorithmSpec");
});
