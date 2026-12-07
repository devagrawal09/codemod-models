import assert from "node:assert/strict";
import { test } from "node:test";
import { openssl } from "../src/index.ts";

test("only the OpenSSL context and its deref builders install TLS trust stores", () => {
  const [facts] = openssl().security();
  const ops = facts?.crypto?.filter((op) => op.api.endsWith(".set_cert_store")) ?? [];
  assert.deepEqual(ops.map((op) => op.api).sort(), [
    "ssl::SslAcceptorBuilder().set_cert_store",
    "ssl::SslConnectorBuilder().set_cert_store",
    "ssl::SslContextBuilder().set_cert_store",
  ]);
  for (const op of ops) {
    assert.equal(op.operation, "tls-config");
    assert.equal(op.protocol, "TLS");
    assert.equal(op.algorithm, undefined);
  }
});
