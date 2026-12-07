import assert from "node:assert/strict";
import { test } from "node:test";
import { rustlsPemfile } from "../src/index.ts";

test("typed PEM decoders report format boundaries, not cryptographic algorithms", () => {
  const [facts] = rustlsPemfile().security();
  assert.ok(facts?.rust?.notPublicKey);
  const excluded = new RegExp(facts.rust.notPublicKey);
  const ops = new Map(facts.crypto?.map((op) => [op.api, op]));
  for (const api of ["certs", "csr"]) {
    assert.equal(ops.get(api)?.operation, "cert-parse");
  }
  for (const api of ["private_key", "rsa_private_keys", "pkcs8_private_keys", "ec_private_keys", "public_keys"]) {
    assert.equal(ops.get(api)?.operation, "key-import");
  }
  for (const [api, op] of ops) {
    assert.equal(excluded.test(`rustls_pemfile::${api}`), false);
    assert.equal(excluded.test(`::rustls_pemfile::${api}`), false);
    assert.equal(op.algorithm, undefined);
  }
  for (const api of ["read_one", "read_all", "read_one_from_slice", "crls", "local::certs", "private_key_store"]) {
    assert.equal(excluded.test(`rustls_pemfile::${api}`), true);
    assert.equal(ops.has(api), false);
  }
});
