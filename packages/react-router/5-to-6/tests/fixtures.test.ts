// The fixtures of the standalone react-router-5-to-6 codemod this package
// replaces (tests/fixtures/<case>/{input,expected}.tsx), each run twice:
// the expected output, then no further change.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrate, RR5 } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = readFileSync(`${root}${name}/input.tsx`, "utf8");
    const expected = readFileSync(`${root}${name}/expected.tsx`, "utf8");
    const first = await migrate({ "package.json": RR5, "src/App.tsx": input }, "src/App.tsx");
    assert.equal(first.text, expected);
    const second = await migrate({ "package.json": RR5, "src/App.tsx": first.text }, "src/App.tsx");
    assert.equal(second.text, expected, "a second run changes nothing");
  });
}
