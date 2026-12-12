import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { runWorkflow } from "codemod/testing";
import { translatePattern, type Issue } from "../src/index.ts";

const workflow = new URL("../workflow.ts", import.meta.url);
const fixtures = fileURLToPath(new URL("./fixtures/", import.meta.url));

interface Output {
  files: { file: string; migrated: number; flagged: Issue[] }[];
  configuration: { file: string; line: number }[];
  leftForYou: string[];
}

async function run(target: Record<string, string>) {
  const result = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(result.ok, result.steps.find((step) => step.error)?.error ?? result.error ?? undefined);
  return { changes: result.changes, output: result.output as unknown as Output };
}

for (const name of readdirSync(fixtures).sort()) {
  test(`Dot batch 5: ${name}`, async () => {
    const input = readFileSync(join(fixtures, name, "input.js"), "utf8");
    const move = ["format-current", "format-invalid"].includes(name);
    const expected = move ? readFileSync(join(fixtures, name, "expected.js"), "utf8") : input;
    const original = { "src/app.js": input };
    const result = await run(original);
    assert.deepEqual(result.changes, move ? { "src/app.js": expected } : {});
    assert.equal(result.output.files[0].migrated, move ? 1 : 0);
    assert.equal(result.output.files[0].flagged.length > 0, !move);
    assert.deepEqual(result.output.leftForYou, move ? [] : ["src/app.js"]);
    const repeated = await run({ "src/app.js": expected });
    assert.deepEqual(repeated.changes, {});
    if (!move) assert.deepEqual(repeated.output, result.output);
  });
}

test("partial CommonJS migration preserves comments, reports reasons, and avoids both helper collisions", async () => {
  const target = { "app.cjs": `const m = require('moment'); // used by the legacy view
const __dfFormat = 1, __dfIsValid = 1;
const a = m(-1).format('DD.MM.YYYY');
const b = m('2024-02-29').format('YYYY');
const c = m(input).format('YYYY');
const d = m(new Date()).format('LLLL');
const e = m() /* keep this */ .format('HH:mm');
const f = m().clone().format('HH:mm');
const g = m()?.format('YYYY');
const h = m();` };
  const result = await run(target);
  const after = result.changes["app.cjs"]!;
  assert.equal(typeof after, "string");
  assert.ok(after.startsWith(`const { format: __dfFormat2, isValid: __dfIsValid2, parseISO: __dfParseISO } = require('date-fns');\n${target["app.cjs"].split("\n")[0]}\n`));
  assert.match(after, /__dfFormat2\(__formatDate, "dd\.MM\.uuuu"\).*new Date\(-1\)/);
  assert.match(after, /__dfFormat2\(__formatDate2, "uuuu"\).*__dfParseISO\('2024-02-29'\)/);
  assert.equal(result.output.files[0].migrated, 2);
  assert.deepEqual(result.output.files[0].flagged.map((x) => x.reason), [
    "unsupported-input", "unsupported-pattern", "commented-call", "not-a-direct-format",
    "optional-or-typed-call", "moment-value-escapes",
  ]);
  assert.deepEqual((await run({ "app.cjs": after })).changes, {});
});

test("detects shared locale or clock settings across the target (including date-fns defaults)", async () => {
  const source = { "src/uses.ts": `import m from "moment"; export const d = m().format("YYYY");` };
  for (const text of [
    `import m from "moment"; m.defineLocale("custom", custom);`,
    `import "moment/locale/fr";`,
    `const clock = require("moment"); clock.now = time;`,
    `require("moment")["locale"]("fr");`,
    `import * as ns from "moment"; ns.locale("fr");`,
    `import { setDefaultOptions as set } from "date-fns"; set({ locale });`,
  ]) {
    const result = await run({ ...source, "src/config.ts": text });
    assert.deepEqual(result.changes, {}, text);
    assert.deepEqual(result.output.configuration, [{ file: "src/config.ts", line: 1 }], text);
    assert.deepEqual(result.output.files.at(-1)?.flagged.map((x) => x.reason), ["shared-configuration"], text);
  }
});

test("blocks nested Moment calls, opaque modules, and possible shadows", async () => {
  for (const [source, reason] of [
    [`import m from "moment"; m(new Date(m().format("YYYY"))).format("YYYY");`, "nested-moment-calls"],
    [`import * as m from "moment"; m().format("YYYY");`, "unsupported-binding"],
    [`const m = require("moment"); function f(require) { return m().format("YYYY"); }`, "possible-require-shadow"],
    [`import m from "moment"; function f(Date) { return m().format("YYYY"); }`, "possible-date-shadow"],
    [`import m from "moment"; globalThis.use(m); m().format("YYYY");`, "possible-shadow-or-escape"],
    [`import m from "moment"; m("2020-01-01T00:00:00Z").format("YYYY");`, "unsupported-input"],
    [`import m from "moment"; m().format(\`YYYY\`);`, "unsupported-pattern"],
    [`import m from "moment"; m().format("YYYY [year]");`, "unsupported-pattern"],
  ]) {
    const result = await run({ "source.js": source });
    assert.deepEqual(result.changes, {}, source);
    assert.equal(result.output.files[0].flagged[0].reason, reason, source);
  }
});

test("keeps ASI and an unbraced if body intact; preserves the manifest", async () => {
  const result = await run({
    "source.js": `import m from "moment";\ninit()\nm().format("YYYY").length\nif (ok) m().format("YYYY")\n`,
    "package.json": `{"dependencies":{"moment":"^2.30.1"}}`,
  });
  const after = result.changes["source.js"]!;
  assert.equal(typeof after, "string");
  assert.deepEqual(Object.keys(result.changes), ["source.js"]);
  assert.match(after, /init\(\)\n;\(\(\(/);
  assert.match(after, /\nif \(ok\) \(\(\(/);
});

test("the allowlist uses calendar days and extended years, never week-year/ordinal tokens", () => {
  assert.equal(translatePattern("MM/DD/YYYY"), "MM/dd/uuuu");
  for (const pattern of ["L", "Do", "MMM", "YYYY-MM-DD Z", "", "YYYY-MM-DD[T]HH:mm:ss"]) {
    assert.equal(translatePattern(pattern), null, pattern);
  }
});
