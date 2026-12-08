import assert from "node:assert/strict";
import { test } from "node:test";
import { azureKeyvaultKeysPy, ENCRYPTION_ALGORITHMS, SIGNATURE_ALGORITHMS } from "../src/index.ts";

test("Azure signature and encryption enums preserve both wire values and SDK spellings", () => {
  assert.deepEqual(ENCRYPTION_ALGORITHMS.rsa_oaep_256, ENCRYPTION_ALGORITHMS["RSA-OAEP-256"]);
  assert.equal(ENCRYPTION_ALGORITHMS.A256GCM, "symmetric");
  assert.equal(SIGNATURE_ALGORITHMS.HS256, "symmetric");
  assert.deepEqual(SIGNATURE_ALGORITHMS.ES512, { family: "ECDSA", algorithm: "ECDSA with SHA-512", key_bits: 521, parameters: "P-521" });
  const [facts] = azureKeyvaultKeysPy().security();
  assert.ok(facts!.crypto!.some(({ api }) => api === "keyvault.keys.crypto.aio.CryptographyClient().wrap_key"));
});
