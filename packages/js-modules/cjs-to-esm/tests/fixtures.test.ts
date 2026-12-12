/**
 * The transform fixtures of Dot's standalone commonjs-to-esm codemod (batch 5, `tests/`), unchanged:
 * tests/fixtures/<case>/{input,expected}.js, each run twice: the expected output, then no further change.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { convert } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const source = readFileSync(`${root}${name}/input.js`, "utf8");
    const expected = readFileSync(`${root}${name}/expected.js`, "utf8");
    const first = await convert(source);
    assert.equal(first.text, expected);
    const second = await convert(first.text);
    assert.equal(second.text, expected, "a second run changes nothing");
  });
}
