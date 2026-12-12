// The fixtures of Dot's eslintrc-to-flat-config (its tests/<case>/{input,expected}/),
// each run as Dot's jssg test runs them: migrateConfig on every legacy config of
// the tree. Then a second run that changes nothing.

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { apply, migrate, tree } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = tree(`${root}${name}/input`);
    const expected = apply(tree(`${root}${name}/expected`), {});
    const first = await migrate(input);
    assert.deepEqual(first.tree, expected);
    for (const row of first.rows) {
      const text = first.tree[row.file];
      if (row.left && text !== undefined) assert.ok(text.includes(`TODO(eslintrc-to-flat): ${row.left}.`), `${row.file} says why it was left`);
    }
    const second = await migrate(first.tree);
    assert.deepEqual(second.tree, first.tree, "a second run changes nothing");
  });
}
