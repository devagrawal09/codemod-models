import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("certificate signing, possession proof and RSA negotiation are distinct", () => {
  const [facts] = model().security();
  const lookup = (api: string) => facts.crypto?.find((op) => op.api === api);
  const issuer = lookup("keys::ssh_key::certificate::Builder().sign");
  assert.equal(issuer?.operation, "sign");
  assert.equal(issuer.key, 0);
  assert.deepEqual(issuer.algorithm, [{ fromKey: true }]);
  assert.deepEqual(facts.rust?.returns?.["keys::ssh_key::certificate::Builder::new_with_random_nonce"],
    { type: "keys::ssh_key::certificate::Builder", fallible: true });
  const auth = lookup("client::Handle().authenticate_openssh_cert");
  assert.equal(auth?.operation, "sign");
  assert.equal(auth.key, 1);
  assert.deepEqual(auth.algorithm, [{ fromKey: true }]);
  assert.equal(lookup("client::Handle().best_supported_rsa_hash")?.operation, "other");
});
