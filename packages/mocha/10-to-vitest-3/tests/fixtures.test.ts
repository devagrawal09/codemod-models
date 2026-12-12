// The fixtures of Dot's standalone mocha-chai-to-vitest codemod this package
// replaces (tests/fixtures/<case>/{input,expected}.js), each run twice: the
// expected output, then no further change. Dot ran them with no package.json
// (no runner declared), as test/<case>.js; so do these. Where this package's
// output differs from Dot's on purpose, EXPECTED holds ours (GAPS.md).

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

/** Our output where it differs from Dot's expected.js on purpose. */
const EXPECTED: Record<string, string> = {};

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = readFileSync(`${root}${name}/input.js`, "utf8");
    const expected = EXPECTED[name] ?? readFileSync(`${root}${name}/expected.js`, "utf8");
    const entry = `test/${name}.js`;
    const first = await migrate({ [entry]: input }, entry);
    assert.equal(first.text, expected);
    assert.equal(first.left, expected.match(/^\/\/ TODO\(mocha-to-vitest\): (.*)\n/m)?.[1] ?? null);
    const second = await migrate({ [entry]: first.text }, entry);
    assert.equal(second.text, expected, "a second run changes nothing");
  });
}
