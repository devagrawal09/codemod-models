import assert from "node:assert/strict";
import { test } from "node:test";
import { pythonSsl } from "../src/index.ts";

test("stdlib SSL constructors configure TLS without doing verification", () => {
  const [facts] = pythonSsl().security();
  assert.equal(facts.library.ecosystem, "platform");
  assert.deepEqual(facts.library.modules, ["ssl"]);
  assert.deepEqual(facts.crypto?.map((op) => op.api), ["SSLContext", "create_default_context"]);
  assert.ok(facts.crypto?.every((op) => op.operation === "tls-config" && op.protocol === "TLS" && !op.algorithm));
});
