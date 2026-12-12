// workflow.ts end to end (tests/workflow-fixtures/<case>/{input,expected}/...):
// the output tree, then a second run that changes nothing. Dot's codemod has
// no workflow fixtures and never touches package.json or setup files; these
// cases cover what this workflow adds: Enzyme's setup and packages removed
// where nothing was left and React is 18 or later.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { apply, run } from "./helpers.ts";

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

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = tree(`${root}${name}/input`);
    const expected = tree(`${root}${name}/expected`);
    const first = await run(input);
    assert.deepEqual(first.tree, apply(expected, {}));
    const second = await run(first.tree);
    assert.deepEqual(second.tree, first.tree, "a second run changes nothing");
  });
}

test("what is left is reported: tests, setup files, a React too old for 16", async () => {
  const left = await run(tree(`${root}left-for-you/input`));
  assert.deepEqual(
    left.output.leftForYou.map((l: any) => l.file),
    ["src/Counter.test.js", "src/setupTests.js"],
  );
  const old = await run(tree(`${root}react-17/input`));
  assert.match(old.output.leftForYou[0].reason, /needs React 18 or later \(declared: \^17\.0\.2\)/);
});

test("a project on another Enzyme major is left alone and reported", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { enzyme: "^2.9.1", react: "^18.3.1" } }),
    "src/a.test.js": `import { mount } from 'enzyme';\nit('x', () => {\n  const w = mount(<p>x</p>);\n  w.text();\n});\n`,
  };
  const { tree: out, output } = await run(target);
  assert.deepEqual(out, apply(target, {}));
  assert.match(output.leftForYou[0].reason, /declares enzyme \^2\.9\.1, not Enzyme 3/);
});
