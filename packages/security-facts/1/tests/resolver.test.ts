import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";

test("a library value held in a class field is followed from every method, however the field got it", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/fields");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});

test("value resolution reuses recursive hits and misses without changing depth or crawl mode", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const { outputs: [result], failures } = run("value-api-probe.ts", "fixtures/value-api");
  assert.deepEqual(failures, []);
  const { recursiveQueries, ...answers } = result;
  assert.ok(recursiveQueries > 1 && recursiveQueries <= 17, `recursive caller lookups: ${recursiveQueries}`);
  assert.deepEqual(answers, {
    missing: null, missingAgain: null, repeatedMissQueries: 0, tooDeep: null,
    withinLimit: "Client()", interprocedural: true, cached: "Client()", repeatedHitQueries: 0,
    otherContext: null, noCrawl: null, canCrawl: "Client()",
  });
});
