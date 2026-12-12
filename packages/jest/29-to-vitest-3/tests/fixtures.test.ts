// The fixtures of Dot's standalone jest-to-vitest codemod this package
// replaces (tests/fixtures/<case>/{input,expected}.js), each run twice: the
// expected output, then no further change. Each runs as src/<case>.test.js
// of a package declaring Jest 29.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JEST29, migrate } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = readFileSync(`${root}${name}/input.js`, "utf8");
    const expected = readFileSync(`${root}${name}/expected.js`, "utf8");
    const entry = `src/${name}.test.js`;
    const first = await migrate({ "package.json": JEST29, [entry]: input }, entry);
    assert.equal(first.text, expected);
    assert.equal(first.left, expected.match(/^\/\/ TODO\(jest-to-vitest\): (.*)\n/)?.[1] ?? null);
    const second = await migrate({ "package.json": JEST29, [entry]: first.text }, entry);
    assert.equal(second.text, expected, "a second run changes nothing");
  });
}
