import assert from "node:assert/strict";
import { test } from "node:test";
import { ironrdpTokio } from "../src/index.ts";

test("RDP finalization is conditional protocol context, not TLS verification", () => {
  const [facts] = ironrdpTokio().security();
  assert.equal(facts.rust?.crate, "ironrdp_tokio");
  assert.deepEqual(facts.crypto?.map(({ api, operation, protocol, algorithm }) => ({ api, operation, protocol, algorithm })), [
    { api: "connect_finalize", operation: "other", protocol: "RDP", algorithm: undefined },
  ]);
  assert.match(facts.crypto![0]!.note!, /only in the negotiated CredSSP/);
});
