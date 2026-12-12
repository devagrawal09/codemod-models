import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

async function migrate(entry: string, text: string): Promise<string> {
  const result = await runWorkflow(workflow, { target: { [entry]: text }, host: "quickjs" });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  return result.changes[entry] ?? text;
}

for (const [suite, ext] of [["fixtures", "js"], ["typed-fixtures", "ts"]] as const) {
  const dir = fileURLToPath(new URL(`./${suite}/`, import.meta.url));
  for (const name of readdirSync(dir).sort()) {
    test(`Dot batch-5: ${name}`, async () => {
      const source = readFileSync(`${dir}${name}/input.${ext}`, "utf8");
      const dot = readFileSync(`${dir}${name}/expected.${ext}`, "utf8");
      const entry = `src/client.${ext}`;
      const first = await migrate(entry, source);
      // Dot drops the last ESM marker. Keep it, without altering any of the substantive expected edits.
      const expected = /^import /m.test(source) && !/^(?:import|export) /m.test(dot)
        ? dot.replace(/^\n/, "export {};\n")
        : dot;
      assert.equal(first, expected);
      assert.equal(await migrate(entry, first), first, "a second run changes nothing");
    });
  }
}

test("does not activate a directive or join statements when dropping a load", async () => {
  const cjs = `const has = require('lodash.includes');\n'use strict';\nlog()\nhas([1], 1);\n`;
  const out = await migrate("a.cjs", cjs);
  assert.equal(out, `;\n'use strict';\nlog()\n;([1]).includes(1);\n`);
  assert.equal(await migrate("a.cjs", out), out);
  const esm = `log()\nimport m from 'lodash/map';\n(foo)();\nconst r = m([1], n => n);\nexport { r };\n`;
  assert.equal(await migrate("b.mjs", esm), `log()\n;\n(foo)();\nconst r = ([1]).map(n => n);\nexport { r };\n`);
});

test("does not rewrite late, non-CommonJS, or typed array includes calls", async () => {
  const tdz = `run();\nconst m = require('lodash/map');\nfunction run() { m([1], n => n); }\n`;
  assert.equal(await migrate("tdz.cjs", tdz), tdz);
  const esm = `const m = require('lodash/map');\nconst result = m([1], n => n);\n`;
  assert.equal(await migrate("a.mjs", esm), esm);
  const mixed = `${esm}export { result };\n`;
  assert.equal(await migrate("a.js", mixed), mixed);
  const requireEsm = esm.replace("lodash/map", "lodash-es/map.js");
  assert.equal(await migrate("a.cjs", requireEsm), requireEsm);
  const typed = `import has from 'lodash/includes';\nconst r = has([1], 'x');\n`;
  assert.equal(await migrate("a.ts", typed), typed);
});

test("only a non-overlapping supported nested call can move", async () => {
  const source = `import has from 'lodash/includes';\nimport m from 'lodash/map';\nconst yes = has(m([1], n => n), 1);\n`;
  assert.equal(await migrate("client.js", source), `import has from 'lodash/includes';\n\nconst yes = has(([1]).map(n => n), 1);\n`);
});
