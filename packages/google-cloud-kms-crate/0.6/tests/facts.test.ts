import assert from "node:assert/strict";
import { test } from "node:test";
import { googleCloudKmsCrate } from "../src/index.ts";

test("the generated protobuf enum names and their numeric representations agree", () => {
  const [model] = googleCloudKmsCrate().security();
  assert.equal(model.rust?.crate, "google_cloud_kms");
  const api = (name: string) => model.crypto?.find((x) => x.api === `client::Client().${name}`);
  const create = api("create_crypto_key")?.rustAlgorithm;
  assert.deepEqual(create?.from, { arg: 0, fields: ["crypto_key", "version_template", "algorithm"] });
  assert.deepEqual(create?.names.EcSignP256Sha256, create?.names["12"]);
  assert.equal(create?.names.HmacSha256, "symmetric");
  assert.equal(create?.names["1"], "symmetric");
  assert.equal(create?.names.PqSignMlDsa65, undefined);
  assert.equal(api("get_public_key")?.operation, "key-export");
  assert.equal(api("asymmetric_verify"), undefined);
  assert.equal(api("asymmetric_decrypt"), undefined);
  assert.ok(model.crypto?.some((x) => x.api.endsWith("KeyManagementServiceClient().asymmetric_decrypt")));
});
