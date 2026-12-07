import assert from "node:assert/strict";
import { test } from "node:test";
import { httpx } from "../src/index.ts";

const [facts] = httpx().security();

test("HTTPX distinguishes identity load from TLS context policy", () => {
  assert.equal(facts.library.modeledFor, "0.28.1");
  assert.deepEqual(facts.library.modules, ["httpx"]);
  const cases = (api: string) => facts.crypto?.filter((op) => op.api === api).map((op) => [op.operation, op.whenArg]);
  const constructor = [["key-import", [{ arg: -1, option: "cert" }]], ["tls-config", [{ arg: -1, option: "verify" }]]];
  assert.deepEqual(cases("Client"), constructor);
  assert.deepEqual(cases("AsyncHTTPTransport"), constructor);
  assert.deepEqual(cases("get"), [["tls-config", [{ arg: -1, option: "verify" }]]]);
  assert.deepEqual(cases("_config.create_ssl_context"), [["key-import", [{ arg: 1, option: "cert" }]], ["tls-config", undefined]]);
  assert.deepEqual(cases("AsyncClient().get"), []);
  assert.ok(facts.crypto?.every((op) => op.protocol === "TLS" && !op.algorithm));
});
