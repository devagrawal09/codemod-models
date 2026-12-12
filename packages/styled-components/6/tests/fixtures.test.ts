import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assertTree, fixtures, runCallback } from "codemod/testing";

const probe = new URL("./probe.ts", import.meta.url);

for (const { name, dir, input, expected } of fixtures(new URL("./fixtures/tsx", import.meta.url))) {
  test(`tsx/${name}`, async () => {
    const run = await runCallback(probe, { target: input, language: "tsx" });
    assertTree(run, expected);
    assert.deepEqual(
      run.outputs,
      JSON.parse(readFileSync(join(dir, "data.json"), "utf8")),
    );
  });
}
