import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("registration starts request new keys; authentication starts request assertions with existing keys", () => {
  const [facts] = model().security();
  const byApi = new Map((facts!.crypto ?? []).map((op) => [op.api, op]));
  const operation = (method: string) => byApi.get(`Webauthn().${method}`)?.operation;
  for (const kind of ["passkey", "securitykey", "attested_passkey", "attested_resident_key"]) {
    assert.equal(operation(`start_${kind}_registration`), "keygen", kind);
    assert.equal(operation(`finish_${kind}_registration`), kind.startsWith("attested_") ? "cert-verify" : "key-import", kind);
    assert.equal(operation(`start_${kind}_authentication`), "other", kind);
    assert.equal(operation(`finish_${kind}_authentication`), "verify", kind);
  }
  assert.equal(operation("start_google_passkey_in_google_password_manager_only_registration"), "keygen");
  assert.equal(operation("start_discoverable_authentication"), "other");
  assert.equal(operation("identify_discoverable_authentication"), "other");
  assert.equal(operation("finish_discoverable_authentication"), "verify");
  assert.equal(operation("finish_discoverable_authentication_v2"), "verify");
});
