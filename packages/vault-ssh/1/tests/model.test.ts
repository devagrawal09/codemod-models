import assert from "node:assert/strict";
import { test } from "node:test";
import { vaultSshCa as ca } from "../src/index.ts";

test("Vault SSH CA generation requires its versioned path and operation-bearing option", () => {
  for (const path of ["/v1/ssh/config/ca", "/v1/teams/ssh/config/ca", "/v1/<mount>/config/ca"]) assert.ok(ca.isRestPath(path));
  for (const path of ["/ssh/config/ca", "/v1/ssh/config", "/v1/ssh/config/ca/more", "/v1/../config/ca"]) assert.ok(!ca.isRestPath(path));
  const body = { api: ca.rest, suppliedKeyPair: false, managedKey: false };
  assert.ok(ca.matches({ ...body, generate: true }));
  assert.ok(!ca.matches({ ...body, generate: false }));
  assert.ok(!ca.matches({ ...body, generate: undefined }));
  assert.ok(!ca.matches({ ...body, generate: true, managedKey: true }));
  assert.ok(!ca.matches({ ...body, generate: true, suppliedKeyPair: true }));
  assert.ok(ca.matches({ ...body, api: ca.sdk, generate: undefined }));
  assert.ok(!ca.matches({ ...body, api: ca.sdk, generate: false }));
  assert.deepEqual(["ed25519", "rsa", "ec"].map((type) => ca.keyType(type)?.family), ["EdDSA", "RSA", "ECDSA"]);
  assert.equal(ca.keyType("unrecognized"), undefined);
});
