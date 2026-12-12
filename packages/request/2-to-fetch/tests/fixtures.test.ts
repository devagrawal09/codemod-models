/**
 * The fixtures of Dot's standalone request-to-native-fetch codemod (batch 5), unchanged:
 * tests/fixtures/<case>/{input,expected}.{js,ts}, each run twice: the expected output, then no further change.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

for (const name of readdirSync(root).sort()) {
  const input = readdirSync(`${root}${name}`).find((f) => f.startsWith("input."))!;
  const ext = input.slice("input.".length);
  test(name, async () => {
    const source = readFileSync(`${root}${name}/${input}`, "utf8");
    const expected = readFileSync(`${root}${name}/expected.${ext}`, "utf8");
    const entry = `src/client.${ext}`;
    const first = await migrate({ [entry]: source }, entry);
    assert.equal(first, expected);
    const second = await migrate({ [entry]: first }, entry);
    assert.equal(second, expected, "a second run changes nothing");
  });
}
