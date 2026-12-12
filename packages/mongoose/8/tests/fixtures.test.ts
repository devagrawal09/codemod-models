import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assertTree, fixtures, runCallback } from "codemod/testing";

const probe = new URL("./probe-model.ts", import.meta.url);
const cases = fixtures(new URL("./fixtures", import.meta.url));

for (const { name, dir, input, expected } of cases) {
  const language = name.split("/")[0];
  if (language === "workflow") continue;
  test(name, async () => {
    const run = await runCallback(probe, { target: input, language });
    assertTree(run, expected);
    assert.deepEqual(
      run.outputs,
      JSON.parse(readFileSync(join(dir, "data.json"), "utf8")),
    );
  });
}
