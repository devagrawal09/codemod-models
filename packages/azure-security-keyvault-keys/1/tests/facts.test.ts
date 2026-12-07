import assert from "node:assert/strict";
import { test } from "node:test";
import { azureSecurityKeyvaultKeys } from "../src/index.ts";

test("Azure uses create parameters and typed signing and encryption requests", () => {
  const [model] = azureSecurityKeyvaultKeys().security();
  assert.equal(model.rust?.crate, "azure_security_keyvault_keys");
  const api = (name: string) => model.crypto?.find((x) => x.api === `KeyClient().${name}`);
  const create = api("create_key")?.rustAlgorithm;
  assert.equal(create?.names.OctHsm, "symmetric");
  assert.deepEqual(create?.size, { field: "key_size", family: "RSA" });
  assert.deepEqual(api("verify")?.rustAlgorithm?.from, { arg: 2, fields: ["algorithm"] });
  assert.equal(api("sign")?.rustAlgorithm?.names.Hs256, "symmetric");
  assert.equal(api("encrypt")?.rustAlgorithm?.names.A256Gcm, "symmetric");
  assert.equal(api("get_key")?.operation, "key-export");
});
