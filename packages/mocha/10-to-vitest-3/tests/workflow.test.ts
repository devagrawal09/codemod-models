// workflow.ts end to end, on Dot's workflow fixtures
// (tests/workflow-fixtures/<case>/{input,expected}/...): the output tree,
// then a second run that changes nothing. Dot's codemod never touches
// package.json or configs; this workflow swaps Mocha, Chai and Sinon for
// Vitest where nothing was left, so files that differ are checked against
// CHANGED (GAPS.md).

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { apply, run } from "./helpers.ts";

const root = fileURLToPath(new URL("./workflow-fixtures/", import.meta.url));

function tree(dir: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir).sort()) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) Object.assign(out, tree(path, `${prefix}${name}/`));
    else out[prefix + name] = readFileSync(path, "utf8");
  }
  return out;
}

/** Where this workflow's output differs from Dot's on purpose: package.json compared as JSON, other files as text. */
const CHANGED: Record<string, Record<string, string>> = {
  "live-parity": { "package.json": `{"type":"module","devDependencies":{"vitest":"^3.2.4"}}` },
  "mocha-globals": {
    "package.json": `{"devDependencies":{"vitest":"^3.2.4"},"scripts":{"test":"vitest run test/"}}`,
    "vitest.config.mjs": `import { defineConfig } from "vitest/config";

export default defineConfig({
  "test": {
    "include": [
      "test/*.{js,cjs,mjs}"
    ]
  }
});
`,
  },
};

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = tree(`${root}${name}/input`);
    const expected = tree(`${root}${name}/expected`);
    const first = await run(input);
    const want = { ...expected };
    for (const [file, text] of Object.entries(CHANGED[name] ?? {})) {
      if (file.endsWith(".json")) {
        assert.deepEqual(JSON.parse(first.tree[file]), JSON.parse(text), file);
        want[file] = first.tree[file];
      } else want[file] = text;
    }
    assert.deepEqual(first.tree, apply(want, {}));
    const second = await run(first.tree);
    assert.deepEqual(second.tree, first.tree, "a second run changes nothing");
  });
}
