import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("TLS policy facts identify an exact API, not an algorithm or a handshake", () => {
  const [facts] = model().security();
  assert.ok(facts);
  assert.equal(facts.library.modeledFor, "0.7.x");
  assert.ok(facts.crypto?.some(({ api }) => api === "config::ClientConfigBuilder().with_native_certs"));
  assert.ok(facts.crypto?.every(({ operation, protocol, algorithm }) =>
    operation === "tls-config" && protocol === "TLS" && algorithm === undefined));
  assert.equal(new Set(facts.crypto?.map(({ api }) => api)).size, facts.crypto?.length);
});
