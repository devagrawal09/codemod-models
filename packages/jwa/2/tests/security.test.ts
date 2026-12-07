import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";
import { jwa } from "../src/index.ts";

test("jwa's factory only names algorithms that it implements", () => {
  const table = jwa().security()[0].crypto![0].algorithm![0];
  assert.ok("names" in table && typeof table.names === "object");
  assert.deepEqual(Object.keys(table.names).sort(), [
    "ES256", "ES384", "ES512", "HS256", "HS384", "HS512", "PS256",
    "PS384", "PS512", "RS256", "RS384", "RS512", "none",
  ]);
  const es512 = table.names.ES512;
  assert.ok(es512 && es512 !== "symmetric");
  assert.equal(es512.key_bits, 521);
});

test("every documented call shape in the fixture is what the model says it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
