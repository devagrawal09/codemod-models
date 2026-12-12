// workflow.ts end to end, on Dot's workflow fixtures
// (tests/workflow-fixtures/<case>/{input,expected}/...): the output tree,
// then a second run that changes nothing. Dot's codemod never touches
// package.json; this workflow swaps Jest for Vitest where nothing was left,
// so a package.json that differs is checked against PACKAGE_JSON (GAPS.md).

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const root = fileURLToPath(new URL("./workflow-fixtures/", import.meta.url));

function tree(dir: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir).sort()) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) Object.assign(out, tree(path, `${prefix}${name}/`));
    else out[prefix + name] = readFileSync(path, "utf8");
  }
  return out;
}

/** The result of applying a run's changes to a tree. */
function apply(input: Record<string, string>, changes: Record<string, string | null | undefined>): Record<string, string> {
  const out = { ...input };
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) delete out[path];
    else if (typeof text === "string") out[path] = text;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** Where this workflow's package.json differs from Dot's on purpose. */
const PACKAGE_JSON: Record<string, string> = {
  "runtime-parity": `{"private":true,"scripts":{"test":"vitest run"},"devDependencies":{"vitest":"3.2.6"}}`,
  "typed-config-with-global": `{"scripts":{"test":"vitest run"},"devDependencies":{"vitest":"^3.2.4","@vitest/coverage-v8":"^3.2.4"}}`,
};

async function run(target: Record<string, string>) {
  const result = await runWorkflow(workflow, { target: target as FileTree, host: "quickjs" });
  assert.ok(result.ok, result.error ?? result.steps.find((s) => s.error)?.error ?? undefined);
  return { tree: apply(target, result.changes as Record<string, string | null>), output: result.output as any };
}

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = tree(`${root}${name}/input`);
    const expected = tree(`${root}${name}/expected`);
    const first = await run(input);
    const want = { ...expected };
    if (PACKAGE_JSON[name]) {
      assert.deepEqual(JSON.parse(first.tree["package.json"]), JSON.parse(PACKAGE_JSON[name]));
      want["package.json"] = first.tree["package.json"];
    }
    assert.deepEqual(first.tree, apply(want, {}));
    const second = await run(first.tree);
    assert.deepEqual(second.tree, first.tree, "a second run changes nothing");
  });
}

test("a project on another Jest major is left alone and reported", async () => {
  const target = { "package.json": JSON.stringify({ devDependencies: { jest: "^27.5.1" } }), "tests/a.test.js": `test("x", () => { jest.fn(); });\n` };
  const { tree: out, output } = await run(target);
  assert.deepEqual(out, apply(target, {}));
  assert.match(output.leftForYou[0].reason, /declares jest \^27\.5\.1, not Jest 29/);
});

test("a file left for you keeps Jest in package.json", async () => {
  const target = {
    "package.json": JSON.stringify({ scripts: { test: "jest" }, devDependencies: { jest: "^29.7.0" } }),
    "tests/a.test.js": `test("x", () => { jest.fn(); });\n`,
    "tests/b.test.js": `test("y", () => { jest.resetAllMocks(); });\n`,
  };
  const { tree: out, output } = await run(target);
  assert.equal(out["tests/a.test.js"], `import { vi } from "vitest";\ntest("x", () => { vi.fn(); });\n`);
  assert.match(out["tests/b.test.js"], /^\/\/ TODO\(jest-to-vitest\): Review unsupported Jest API resetAllMocks\./);
  assert.equal(out["package.json"], target["package.json"]);
  assert.deepEqual(output.leftForYou.map((l: any) => l.file), ["tests/b.test.js"]);
});
