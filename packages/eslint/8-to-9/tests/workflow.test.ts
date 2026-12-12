// workflow.ts end to end on all of Dot's fixtures, as Dot's
// verification/check-workflow.sh runs them: its workflow-tests (extensionless,
// JSON, YAML) and its tests, each twice. None declares eslint in a
// package.json, so the package.json step changes nothing here (extra.test.ts
// covers it).

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { apply, runMigration, tree } from "./helpers.ts";

for (const suite of ["workflow-fixtures", "fixtures"]) {
  const root = fileURLToPath(new URL(`./${suite}/`, import.meta.url));
  for (const name of readdirSync(root).sort()) {
    test(`${suite}/${name}`, async () => {
      const input = tree(`${root}${name}/input`);
      const expected = apply(tree(`${root}${name}/expected`), {});
      const first = await runMigration(input);
      assert.deepEqual(first.tree, expected);
      const second = await runMigration(first.tree);
      assert.deepEqual(second.tree, first.tree, "a second run changes nothing");
    });
  }
}
