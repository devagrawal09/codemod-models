import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("passkey start and finish methods are facts", () => {
  const [facts] = model().security();
  const apis = new Set((facts!.crypto ?? []).map((op) => op.api));
  for (const name of [
    "start_passkey_registration",
    "finish_passkey_registration",
    "start_passkey_authentication",
    "finish_passkey_authentication",
    "start_discoverable_authentication",
    "finish_discoverable_authentication",
    "start_securitykey_authentication",
    "finish_attested_passkey_registration",
  ]) {
    assert.equal(apis.has(`Webauthn().${name}`), true, name);
  }
  assert.equal((facts!.crypto ?? []).find((op) => op.api === "Webauthn().finish_passkey_authentication")!.operation, "verify");
  assert.equal((facts!.crypto ?? []).find((op) => op.api === "Webauthn().finish_passkey_registration")!.operation, "key-import");
});
