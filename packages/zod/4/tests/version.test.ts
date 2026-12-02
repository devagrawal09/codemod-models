import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, output, run, ZOD_4 } from "./harness.ts";

const countSchemas = `return findSchemas(root).length;`;
const texts = `return findSchemas(root).map((s) => s.node.text());`;
const file = `import { z } from "zod";\nexport const Name = z.string();\n`;
const ZOD_3 = JSON.stringify({ dependencies: { zod: "^3.23.8" } });
const ZOD_3_25 = JSON.stringify({ dependencies: { zod: "^3.25.0" } });

const refused: [string, string, RegExp][] = [
  ["a file whose package declares a zod with no Zod 4 API", ZOD_3, /a\.ts: package\.json declares zod \^3\.23\.8; zod\(\) reads Zod 4 \(pass zod\(\{ checkVersion: false \}\)/],
  ["a file with no zod declaration above it", "{}", /a\.ts: no package\.json at or above it declares zod; .*zod\(\{ checkVersion: false \}\)/],
];

for (const [name, manifest, message] of refused) {
  test(`${name} throws, naming the file and checkVersion`, async () => {
    const r = await run(countSchemas, { "package.json": manifest, "a.ts": file });
    assert.match(failure(r), message);
  });
}

test("checkVersion: false reads a file whatever its package declares", async () => {
  const r = await run(countSchemas, { "package.json": ZOD_3, "a.ts": file }, { options: "{ checkVersion: false }" });
  assert.equal(output(r), 1);
});

test("the nearest package.json that declares zod decides", async () => {
  const r = await run(countSchemas, { "package.json": ZOD_3, "apps/web/package.json": ZOD_4, "apps/web/a.ts": file });
  assert.equal(output(r), 1);
});

test("on zod 4, zod, zod/mini and the zod/v4 subpaths are Zod 4 and zod/v3 is not", async () => {
  const r = await run(texts, {
    "a.ts": `import { z } from "zod";
import * as m from "zod/mini";
import { z as v4 } from "zod/v4";
import { z as v3 } from "zod/v3";
export const A = z.string();
export const B = m.string();
export const C = v4.number();
export const D = v3.boolean();
`,
  });
  assert.deepEqual(output(r), ["z.string()", "m.string()", "v4.number()"]);
});

test("on zod 3.25, only the zod/v4 subpaths are Zod 4", async () => {
  const r = await run(texts, {
    "package.json": ZOD_3_25,
    "a.ts": `import { z } from "zod";
import { z as next } from "zod/v4";
import * as mini from "zod/v4-mini";
export const A = z.string();
export const B = next.email();
export const C = mini.number();
`,
  });
  assert.deepEqual(output(r), ["next.email()", "mini.number()"]);
});

test("an unknown option throws", async () => {
  const r = await run(countSchemas, { "a.ts": file }, { options: "{ major: 4 }" });
  assert.match(failure(r), /zod\(\): unknown option "major"/);
});
