import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";

const probe = new URL("./probe.ts", import.meta.url);
const cases = fixtures(new URL("./fixtures/javascript", import.meta.url));

for (const { name, dir, input, expected } of cases) {
  test(name, async () => {
    const run = await runWorkflow(probe, { target: input, host: "quickjs" });
    assertTree(run, expected);
    assert.deepEqual(
      run.output,
      JSON.parse(readFileSync(join(dir, "data.json"), "utf8")),
    );
  });
}
