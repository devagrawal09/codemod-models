import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("PKI returns the leaf private key; Transit service keys may be exportable", () => {
  const ops = model().security()[0].crypto!;
  assert.match(ops.find((op) => op.api === "pki::cert::generate")!.note!, /response includes the generated leaf private key/);
  assert.match(ops.find((op) => op.api === "transit::data::sign")!.note!, /can be configured as exportable/);
});

test("certificate verification disables only on explicit false; omission can read the environment", () => {
  const [facts] = model().security();
  const [verify] = facts.switches!;
  assert.deepEqual(verify.unsafe, [false]);
  assert.equal(verify.concern, "tls-verify");
  assert.match(verify.note!, /VAULT_SKIP_VERIFY/);
  assert.ok(facts.crypto!.some((op) => op.api === verify.api && op.operation === "tls-config"));
});

test("SSH CA generation, import, export and signing are remote and have no client algorithm", () => {
  const [facts] = model().security();
  const ca = facts.crypto!.filter(({ api }) => api.startsWith("ssh::ca::"));
  assert.deepEqual(ca.map(({ operation }) => operation), ["keygen", "key-import", "key-export", "sign"]);
  assert.ok(ca.every((op) => op.protocol === "SSH" && op.managed && !op.algorithm));
});
