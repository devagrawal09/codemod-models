import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { test } from "node:test";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";

import { REACT_18 } from "./harness.ts";

const workflow = new URL("../workflow.ts", import.meta.url);
const root = new URL("./dot-fixtures/", import.meta.url);

// Dot leaves four of these untouched successfully; the Unicode rewrite is
// instead rolled back by commitChanges. Require the specific failure, not just no edits.
const failures: Record<string, string> = {
  "competing-and-read-defaults": ':1: "text" already has a default',
  "render-callback": ":2: render() with a callback has no createRoot equivalent; move the callback into an effect",
  "render-unicode": ': edit produced a syntax error at 2:4 (unexpected "} from")',
  "spread-and-undestructured-defaults": ':2: only plain "name: value" entries can move into the destructuring',
  "whole-props-and-rest": ':1: "title" is already a name in First',
};

// Batch 5's input/expected pairs are unchanged; current.* pins known differences (GAPS.md).
for (const fixture of fixtures(root)) {
  test(`Dot: ${fixture.name}`, async () => {
    const ext = extname(fixture.input);
    const path = `${fixture.name}${ext}`;
    const input = readFileSync(fixture.input, "utf8");
    const target = { "package.json": REACT_18, [path]: input };
    const first = await runWorkflow(workflow, { host: "quickjs", target });
    const failure = failures[fixture.name];
    if (failure) {
      assert.equal(first.status, "failed");
      assert.equal(first.step("Migrate to React 19").status, "failed");
      assert.ok(first.error?.endsWith(`${path}${failure}`), first.error ?? "expected workflow error");
      assert.deepEqual(first.files, target, "the failed callback must leave the file intact");
      return;
    }

    const dot = readFileSync(fixture.expected, "utf8");
    const current = join(fixture.dir, `current${ext}`);
    const expected = existsSync(current) ? readFileSync(current, "utf8") : dot;
    if (existsSync(current)) assert.notEqual(expected, dot, "remove the override when the outputs agree");
    const tree = { ...target, [path]: expected };
    assertTree(first, tree);
    assert.equal(first.step("Migrate to React 19").status, "succeeded");

    const second = await runWorkflow(workflow, { host: "quickjs", target: first.files });
    assertTree(second, tree);
    assert.equal(second.step("Migrate to React 19").status, "succeeded");
  });
}
