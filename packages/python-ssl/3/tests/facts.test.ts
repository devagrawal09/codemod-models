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
  assert.deepEqual(facts.crypto?.filter((op) => op.api.includes("()")).map((op) => [op.api, op.operation]), [
    ["SSLContext().load_cert_chain", "key-import"],
    ["SSLContext().set_ciphers", "tls-config"],
  ]);
});
