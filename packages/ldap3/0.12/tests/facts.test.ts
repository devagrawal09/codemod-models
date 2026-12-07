import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("StartTLS precedes bind and verification settings do not override a supplied connector", () => {
  const ops = model().security()[0].crypto!;
  assert.match(ops.find((op) => op.api.endsWith(".set_starttls"))!.note!, /before LDAP bind/);
  assert.match(ops.find((op) => op.api.endsWith(".set_no_tls_verify"))!.note!, /only crate-built/);
});

test("only the explicit no-verification switch is unsafe by itself", () => {
  const [fact] = model().security();
  assert.deepEqual(fact!.switches?.map(({ api, arg, unsafe }) => ({ api, arg, unsafe })), [
    { api: "LdapConnSettings().set_no_tls_verify", arg: 0, unsafe: [true] },
  ]);
});
