import assert from "node:assert/strict";
import { test } from "node:test";
import { aiohttp } from "../src/index.ts";

const [facts] = aiohttp().security();

test("aiohttp only treats ssl options on the client request and TCP connector APIs as TLS", () => {
  assert.equal(facts.library.modeledFor, "3.13.3");
  assert.deepEqual(facts.library.modules, ["aiohttp"]);
  const ops = new Map(facts.crypto?.map((op) => [op.api, op]));
  for (const api of ["connector.TCPConnector", "client.request", "ClientSession().get", "client.ClientSession().ws_connect"]) {
    assert.equal(ops.get(api)?.operation, "tls-config", api);
    assert.deepEqual(ops.get(api)?.whenArg?.[0], { arg: -1, option: "ssl" }, api);
  }
  assert.equal(ops.has("ClientSession"), false);
  assert.ok(facts.crypto?.every((op) => op.protocol === "TLS" && !op.algorithm));
});
