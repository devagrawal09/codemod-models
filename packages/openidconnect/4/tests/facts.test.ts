import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("discovery configures verification; RSA import does not choose RS256", () => {
  const [facts] = model().security();
  const ops = new Map(facts.crypto!.map((op) => [op.api, op]));
  for (const api of ["Client().id_token_verifier", "IdTokenVerifier::new_public_client", "IdTokenVerifier::new_confidential_client"]) {
    assert.equal(ops.get(api)!.operation, "other");
    assert.equal(ops.get(api)!.algorithm, undefined);
  }
  assert.equal(ops.get("IdToken().claims")!.key, undefined);
  assert.deepEqual(ops.get("CoreRsaPrivateSigningKey::from_pem")!.algorithm,
    [{ fixed: { family: "RSA", algorithm: "RSA", key_bits: null, function: "signature" } }]);
  const patterns = facts.rust!.constants!.map((rule) => rule.pattern).join(" ");
  assert.doesNotMatch(patterns, /P521|::None|id_token_verifier/);
});

test("ID-token header algorithm and existing key lookups are not verification or import", () => {
  const [facts] = model().security();
  for (const receiver of ["IdToken", "core::CoreIdToken"]) {
    for (const method of ["signing_alg", "signing_key"]) {
      const operation = facts.crypto?.find((op) => op.api === `${receiver}().${method}`);
      assert.equal(operation?.operation, "other");
      assert.equal(operation.algorithm, undefined);
    }
  }
});
