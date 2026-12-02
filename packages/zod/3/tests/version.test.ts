import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, output, run, ZOD_3 } from "./harness.ts";

const countSchemas = `return findSchemas(root).length;`;
const file = `import { z } from "zod";\nexport const Name = z.string();\n`;
const ZOD_2 = JSON.stringify({ dependencies: { zod: "^2.0.0" } });
const ZOD_LATER = JSON.stringify({ dependencies: { zod: "^4.0.0" } });
const ZOD_3_25 = JSON.stringify({ dependencies: { zod: "^3.25.0" } });

const refused: [string, string, RegExp][] = [
  ["a file whose package declares an earlier major", ZOD_2, /a\.ts: package\.json declares zod \^2\.0\.0; zod\(\) reads Zod 3 \(pass zod\(\{ checkVersion: false \}\)/],
  ["a file with no zod declaration above it", "{}", /a\.ts: no package\.json at or above it declares zod; .*zod\(\{ checkVersion: false \}\)/],
];

for (const [name, manifest, message] of refused) {
  test(`${name} throws, naming the file and checkVersion`, async () => {
    const r = await run(countSchemas, { "package.json": manifest, "a.ts": file });
    assert.match(failure(r), message);
  });
}

test("checkVersion: false reads a file whatever its package declares", async () => {
  const r = await run(countSchemas, { "package.json": ZOD_2, "a.ts": file }, { options: "{ checkVersion: false }" });
  assert.equal(output(r), 1);
});

test("the nearest package.json that declares zod decides", async () => {
  const r = await run(countSchemas, { "package.json": ZOD_2, "apps/web/package.json": ZOD_3, "apps/web/a.ts": file });
  assert.equal(output(r), 1);
});

test("on a later zod package, only zod/v3 imports are Zod 3", async () => {
  const r = await run(`return findSchemas(root).map((s) => s.node.text());`, {
    "package.json": ZOD_LATER,
    "a.ts": `import { z } from "zod";\nimport { z as z3 } from "zod/v3";\nexport const A = z.string();\nexport const B = z3.number();\n`,
  });
  assert.deepEqual(output(r), ["z3.number()"]);
});

test("on zod 3.25, both zod and zod/v3 are Zod 3 and other subpaths are not", async () => {
  const r = await run(`return findSchemas(root).map((s) => s.node.text());`, {
    "package.json": ZOD_3_25,
    "a.ts": `import { z } from "zod";\nimport { z as v3 } from "zod/v3";\nimport { z as next } from "zod/v4";\nexport const A = z.string();\nexport const B = v3.number();\nexport const C = next.email();\n`,
  });
  assert.deepEqual(output(r), ["z.string()", "v3.number()"]);
});

test("an unknown option throws", async () => {
  const r = await run(countSchemas, { "a.ts": file }, { options: "{ major: 3 }" });
  assert.match(failure(r), /zod\(\): unknown option "major"/);
});
