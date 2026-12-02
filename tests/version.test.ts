import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, NUQS_1, output, run } from "./harness.ts";

const countStates = `return findQueryStates(root).length;`;
const file = `import { useQueryState } from "nuqs";\nexport const useQ = () => useQueryState("q");\n`;
const OTHER_MAJOR = JSON.stringify({ dependencies: { nuqs: "^3.0.0" } });

const refused: [string, string, RegExp][] = [
  ["a file whose package declares another major", OTHER_MAJOR, /a\.ts: package\.json declares nuqs \^3\.0\.0; nuqs1\(\) reads nuqs 1 \(pass nuqs1\(\{ checkVersion: false \}\)/],
  ["a file with no nuqs declaration above it", "{}", /a\.ts: no package\.json at or above it declares nuqs; .*nuqs1\(\{ checkVersion: false \}\)/],
];

for (const [name, manifest, message] of refused) {
  test(`${name} throws, naming the file and checkVersion`, async () => {
    const r = await run(countStates, { "package.json": manifest, "a.ts": file });
    assert.match(failure(r), message);
  });
}

test("checkVersion: false reads a file whatever its package declares", async () => {
  const r = await run(countStates, { "package.json": OTHER_MAJOR, "a.ts": file }, { options: "{ checkVersion: false }" });
  assert.equal(output(r), 1);
});

test("the nearest package.json that declares nuqs decides the major", async () => {
  const r = await run(countStates, {
    "package.json": OTHER_MAJOR,
    "apps/web/package.json": NUQS_1,
    "apps/web/a.ts": file,
  });
  assert.equal(output(r), 1);
});

test("an unknown option throws", async () => {
  const r = await run(countStates, { "a.ts": file }, { options: "{ major: 1 }" });
  assert.match(failure(r), /nuqs1\(\): unknown option "major"/);
});
