/**
 * Dot's caller audit fixtures (batch 5, `audit-tests/`), unchanged, each run twice. `expected/` is the tree after
 * flagging callers only (Dot ran flag-callers.ts alone on them); `expected/` with `workflow-expected/` over it is
 * the tree after the whole workflow. Workflow fixtures (`workflow-tests/`) run the whole workflow.
 */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { flagOnly, readTree, workflow } from "./helpers.ts";

const audit = fileURLToPath(new URL("./audit-fixtures/", import.meta.url));
const workflows = fileURLToPath(new URL("./workflow-fixtures/", import.meta.url));

for (const name of readdirSync(audit).sort()) {
  const input = readTree(`${audit}${name}/input`);
  const flagged = readTree(`${audit}${name}/expected`);
  test(`audit ${name}: flagging callers`, async () => {
    const first = await flagOnly(input);
    assert.deepEqual(first, flagged);
    assert.deepEqual(await flagOnly(first), flagged, "a second run changes nothing");
  });
  test(`audit ${name}: the workflow`, async () => {
    const expected = { ...flagged, ...readTree(`${audit}${name}/workflow-expected`) };
    const first = await workflow(input);
    assert.deepEqual(first.tree, expected);
    assert.deepEqual((await workflow(first.tree)).tree, expected, "a second run changes nothing");
  });
}

for (const name of readdirSync(workflows).sort()) {
  test(`workflow ${name}`, async () => {
    const input = readTree(`${workflows}${name}/input`);
    const expected = readTree(`${workflows}${name}/expected`);
    const first = await workflow(input);
    assert.deepEqual(first.tree, expected);
    assert.deepEqual((await workflow(first.tree)).tree, expected, "a second run changes nothing");
  });
}
