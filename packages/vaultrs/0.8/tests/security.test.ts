import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";

test("every documented call shape in the fixture is what the crate's facts say it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
