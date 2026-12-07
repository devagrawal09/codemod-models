import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";
import { ecdsaSigFormatter } from "../src/index.ts";

test("both encoding directions only name the three supported ECDSA formats", () => {
  for (const fact of ecdsaSigFormatter().security()[0].crypto!) {
    const rule = fact.algorithm![0];
    assert.ok("names" in rule && typeof rule.names === "object");
    assert.deepEqual(Object.keys(rule.names), ["ES256", "ES384", "ES512"]);
    const es512 = rule.names.ES512;
    assert.ok(es512 && es512 !== "symmetric");
    assert.equal(es512.key_bits, 521);
  }
});

test("every documented call shape in the fixture is what the model says it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
