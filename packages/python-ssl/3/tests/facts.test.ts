import assert from "node:assert/strict";
import { test } from "node:test";
import { pythonSsl } from "../src/index.ts";

test("stdlib SSL constructors configure TLS without doing verification", () => {
  const [facts] = pythonSsl().security();
  assert.equal(facts.library.ecosystem, "platform");
  assert.deepEqual(facts.library.modules, ["ssl"]);
  const constructors = facts.crypto?.filter((op) => !op.api.includes("()"));
  assert.deepEqual(constructors?.map((op) => op.api), ["SSLContext", "create_default_context"]);
  assert.ok(constructors?.every((op) => op.operation === "tls-config" && op.protocol === "TLS" && !op.algorithm));
});

test("client certificate and cipher configuration belong to the SSLContext receiver", () => {
  const [facts] = pythonSsl().security();
  assert.equal(facts.results?.create_default_context, "SSLContext()");
  assert.deepEqual(facts.crypto?.filter((op) => op.api.includes("()") && !op.access).map((op) => [op.api, op.operation]), [
    ["SSLContext().load_cert_chain", "key-import"],
    ["SSLContext().set_ciphers", "tls-config"],
  ]);
});

test("protocol version bounds and disable flags are property writes, not algorithms", () => {
  const writes = pythonSsl().security()[0].crypto?.filter((op) => op.access === "property-write") ?? [];
  assert.deepEqual(writes.map((op) => [op.api, op.writeValue?.kind]), [
    ["SSLContext().minimum_version", "enum"],
    ["SSLContext().maximum_version", "enum"],
    ["SSLContext().options", "flags"],
  ]);
  assert.equal(writes[0].writeValue?.names["ssl.TLSVersion.TLSv1_2"], "TLS 1.2");
  assert.equal(writes[2].writeValue?.names["ssl.OP_NO_TLSv1_3"], "OP_NO_TLSv1_3");
  assert.equal(writes[2].writeValue?.names["ssl.OP_NO_COMPRESSION"], undefined);
  assert.ok(writes.every((op) => op.operation === "tls-config" && op.protocol === "TLS" && !op.algorithm));
});
