import assert from "node:assert/strict";
import { test } from "node:test";
import { requests } from "../src/index.ts";

const [facts] = requests().security();

test("Requests identity facts pin 2.32.5 and require the cert parameter", () => {
  assert.equal(facts.library.modeledFor, "2.32.5");
  assert.deepEqual(facts.library.modules, ["requests"]);
  const ops = new Map(facts.crypto?.map((op) => [op.api, op]));
  for (const [api, arg] of [["get", -1], ["api.patch", -1], ["Session().request", 14],
    ["sessions.Session().get", -1], ["session().send", -1]] as const) {
    const op = ops.get(api);
    assert.equal(op?.operation, "key-import", api);
    assert.deepEqual(op?.whenArg, [{ arg, option: "cert" }], api);
    assert.equal(op?.algorithm, undefined, api);
  }
  assert.equal(ops.has("Request"), false);
});
