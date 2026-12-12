import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { test } from "node:test";
import { assertTree, fixtures } from "codemod/testing";

import { EXPRESS_5, runOn } from "./harness.ts";

const root = new URL("./dot-fixtures/", import.meta.url);
const notes: Record<string, string[]> = {
  "explicit-content-type-and-dynamic-param": [
    "explicit-content-type-and-dynamic-param.js:8: req.param() is gone in Express 5; read req.params, req.body or req.query",
  ],
};

// Batch 5's input/expected pairs are unchanged; current.* pins known differences (GAPS.md).
for (const fixture of fixtures(root)) {
  test(`Dot: ${fixture.name}`, async () => {
    const ext = extname(fixture.input);
    const path = `${fixture.name}${ext}`;
    const dot = readFileSync(fixture.expected, "utf8");
    const current = join(fixture.dir, `current${ext}`);
    const expected = existsSync(current) ? readFileSync(current, "utf8") : dot;
    if (existsSync(current)) assert.notEqual(expected, dot, "remove the override when the outputs agree");

    const first = await runOn({ [path]: readFileSync(fixture.input, "utf8") });
    const tree = { ...EXPRESS_5, [path]: expected };
    assertTree(first, tree);
    for (const step of first.steps) assert.equal(step.status, "succeeded", step.error ?? step.label);
    const output = first.output as { packages: string[]; leftForYou: string[]; failed: string[] };
    assert.deepEqual(output.packages, ["."]);
    assert.deepEqual(output.failed, []);
    assert.deepEqual(
      output.leftForYou.map((note) => note.replace(/^(?:\/.*\/)?(?=[^/:]+:\d+:)/, "")),
      notes[fixture.name] ?? [],
    );

    const second = await runOn(first.files);
    assertTree(second, tree);
    assert.deepEqual(second.output, { packages: [], leftForYou: [] });
  });
}
