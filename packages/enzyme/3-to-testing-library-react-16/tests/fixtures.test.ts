// The fixtures of Dot's standalone enzyme-to-react-testing-library codemod
// (batch 5) this package replaces (tests/fixtures/<case>/{input,expected}.*),
// each run twice: the expected output, then no further change. Each runs as
// src/<case>.test.<ext> of a React 18 package declaring Enzyme 3. Where the
// output differs from Dot's on purpose, CHANGED holds it (GAPS.md).

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ENZYME3, migrate } from "./helpers.ts";

const root = fileURLToPath(new URL("./fixtures/", import.meta.url));

/** Where this migration's output differs from Dot's on purpose. */
const CHANGED: Record<string, string> = {
  // The inner `const wrapper = 'internal'` is another binding: test two's wrapper moves.
  "commented-and-shadowed": `/* © */
import { render as rtlRender } from "@testing-library/react";
/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { mount } from 'enzyme';
it('one', () => {
  const wrapper = mount(/* preserve */ <Item />);
  expect(wrapper.find('p').length).toBe(1);
});
it('two', () => {
  const wrapper = rtlRender(<Item />);
  (() => {
    const wrapper = 'internal';
    console.log(wrapper);
  })();
  expect((wrapper.container.textContent ?? "")).toBe('Text');
});
`,
};

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const files = readdirSync(`${root}${name}`);
    const ext = files.find((f) => f.startsWith("input."))!.slice("input.".length);
    const input = readFileSync(`${root}${name}/input.${ext}`, "utf8");
    const expected = CHANGED[name] ?? readFileSync(`${root}${name}/expected.${ext}`, "utf8");
    const entry = `src/${name}.test.${ext}`;
    const first = await migrate({ "package.json": ENZYME3, [entry]: input }, entry);
    assert.equal(first.text, expected);
    assert.equal(first.left !== null, /TODO\(enzyme-to-rtl\)/.test(expected) && /from ['"]enzyme['"]|require\(['"]enzyme['"]\)/.test(expected));
    const second = await migrate({ "package.json": ENZYME3, [entry]: first.text }, entry);
    assert.equal(second.text, expected, "a second run changes nothing");
  });
}
