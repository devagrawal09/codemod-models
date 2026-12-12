import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { test } from "node:test";
import { assertTree, fixtures, runWorkflow, type FileTree } from "codemod/testing";

import { VUE_2 } from "./harness.ts";

const workflow = new URL("../workflow.ts", import.meta.url);
const root = new URL("./dot-fixtures/", import.meta.url);
const VUE_3 = JSON.stringify({ dependencies: { vue: "^3.5.13" } });

const notes: Record<string, string[]> = {
  "js/extend-shadow": ["js/extend-shadow.js:1: import Vue: Vue 3 has no default export; this file still uses Vue"],
  "js/global-filter": [
    "js/global-filter.js:2: Vue.filter: Vue 3 has no global Vue; move this onto the app (app.component, app.directive, app.mixin, app.config, app.config.globalProperties)",
    "js/global-filter.js:1: import Vue: Vue 3 has no default export; this file still uses Vue",
  ],
};

// Batch 6's tests (sfc/) and js-tests (js/), staged as .vue and .js as in
// verification/check-workflow.sh. current.* pins known differences (GAPS.md).
const cases = fixtures(root).map((fixture) => {
  const ext = extname(fixture.input);
  const dot = readFileSync(fixture.expected, "utf8");
  const current = join(fixture.dir, `current${ext}`);
  const expected = existsSync(current) ? readFileSync(current, "utf8") : dot;
  if (existsSync(current)) assert.notEqual(expected, dot, "remove the override when the outputs agree");
  return {
    name: fixture.name,
    path: `${fixture.name}${ext === ".html" ? ".vue" : ext}`,
    input: readFileSync(fixture.input, "utf8"),
    expected,
  };
});

async function verify(target: FileTree, expected: FileTree, packages: string[], leftForYou: string[]) {
  const run = await runWorkflow(workflow, { host: "quickjs", target });
  assertTree(run, expected);
  for (const step of run.steps) assert.equal(step.status, "succeeded", step.error ?? step.label);
  const output = run.output as { packages: string[]; leftForYou: string[] };
  assert.deepEqual(output.packages, packages);
  assert.deepEqual([...output.leftForYou].sort(), [...leftForYou].sort());
  return run.files;
}

for (const { name, path, input, expected } of cases) {
  test(`Dot: ${name}`, async () => {
    await verify({ "package.json": VUE_2, [path]: input }, { "package.json": VUE_3, [path]: expected }, ["."], notes[name] ?? []);
  });
}

test("Dot workflow: both suites in one target, then replay", async () => {
  const target = { "package.json": VUE_2, ...Object.fromEntries(cases.map((c) => [c.path, c.input])) };
  const expected = { "package.json": VUE_3, ...Object.fromEntries(cases.map((c) => [c.path, c.expected])) };
  const leftForYou = Object.values(notes).flat();
  const first = await verify(target, expected, ["."], leftForYou);
  await verify(first, expected, [], []);
  // Dot's second run re-enters the transform; reset the version gate to check that too.
  await verify({ ...first, "package.json": VUE_2 }, expected, ["."], leftForYou);
});
