import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";

test("a library value held in a class field is followed from every method, however the field got it", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/fields");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
