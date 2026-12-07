import assert from "node:assert/strict";
import { test } from "node:test";
import { urllib3 } from "../src/index.ts";

const [facts] = urllib3().security();

test("urllib3 differentiates its HTTPS identity, version, and cipher settings", () => {
  assert.equal(facts.library.modeledFor, "2.6.3");
  assert.deepEqual(facts.library.modules, ["urllib3"]);
  const fact = (api: string, operation: string) => facts.crypto?.find((op) => op.api === api && op.operation === operation);
  const identity = fact("HTTPSConnectionPool", "key-import");
  assert.deepEqual(identity?.whenArg, [{ arg: 10, option: "cert_file" }]);
  assert.deepEqual(identity?.key, { arg: 9, option: "key_file" });
  assert.deepEqual(fact("PoolManager", "tls-config")?.whenArg, ["ssl_context", "ssl_version", "ssl_minimum_version", "ssl_maximum_version"]
    .map((option) => ({ arg: -1, option })));
  assert.match(fact("util.ssl_.create_urllib3_context", "tls-config")?.note ?? "", /set_ciphers/);
  assert.deepEqual(fact("util.ssl_wrap_socket", "tls-config")?.whenArg?.[1], { arg: 7, option: "ciphers" });
  assert.ok(facts.crypto?.every((op) => op.protocol === "TLS" && !op.algorithm));
});
