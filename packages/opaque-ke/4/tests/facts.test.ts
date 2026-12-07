import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("state.finish and the deserialize methods are facts", () => {
  const [facts] = model().security();
  const byApi = new Map((facts!.crypto ?? []).map((op) => [op.api, op]));
  assert.equal(byApi.get("ServerLogin::start")!.operation, "key-agreement");
  assert.equal(byApi.get("ServerLogin().finish")!.operation, "key-agreement");
  assert.equal(byApi.get("ClientLogin().finish")!.operation, "key-agreement");
  assert.equal(byApi.get("ClientRegistration().finish")!.operation, "keygen");
  assert.equal(byApi.get("ClientRegistration::deserialize")!.operation, "other");
  assert.equal(byApi.get("ServerRegistration::finish")!.operation, "other");
  assert.equal(byApi.get("ServerRegistration::deserialize")!.operation, "key-import");
  for (const api of ["RegistrationResponse::deserialize", "RegistrationUpload::deserialize", "keypair::PublicKey::deserialize"]) {
    assert.equal(byApi.get(api)!.operation, "key-import", api);
    assert.equal(byApi.get(api)!.key, 0, api);
  }
  for (const api of ["RegistrationRequest::deserialize", "CredentialFinalization::deserialize"]) {
    assert.notEqual(byApi.get(api)?.operation, "key-import", api);
  }
  assert.equal(byApi.get("ClientLogin::deserialize")!.operation, "key-import");
  assert.equal(byApi.get("ServerLogin::deserialize")!.operation, "key-import");
  assert.equal(byApi.get("ServerSetup().serialize")!.operation, "key-export");
  assert.ok((facts!.rust!.exports ?? []).includes("ServerLogin"));
});
