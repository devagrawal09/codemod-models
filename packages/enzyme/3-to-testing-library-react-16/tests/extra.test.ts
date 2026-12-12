// Cases beyond Dot's fixtures: what the models add (bindings resolved, TypeScript, Enzyme.mount, a local Error).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENZYME3, migrate } from "./helpers.ts";

test("a local mount isn't Enzyme's; the unused import is left with a TODO", async () => {
  const input = `import { mount } from 'enzyme';\nit('x', () => {\n  const mount = (el) => el;\n  const w = mount(<p>x</p>);\n  w.text();\n});\n`;
  const out = await migrate({ "package.json": ENZYME3, "src/a.test.js": input }, "src/a.test.js");
  assert.equal(out.migrated, false);
  assert.match(out.text, /^\/\* TODO\(enzyme-to-rtl\)/);
  assert.match(out.left!, /mount is never called/);
});

test("TypeScript tests go through jssg's semantic analysis the same way", async () => {
  const input = `import { mount } from 'enzyme';\nit('x', () => {\n  const w = mount(<p className="a">x</p>);\n  expect(w.find('p.a').exists()).toBe(true);\n});\n`;
  const out = await migrate({ "package.json": ENZYME3, "src/a.test.tsx": input }, "src/a.test.tsx");
  assert.equal(
    out.text,
    `import { render as rtlRender } from "@testing-library/react";\nit('x', () => {\n  const w = rtlRender(<p className="a">x</p>);\n  expect((w.container.querySelector("p.a") !== null)).toBe(true);\n});\n`,
  );
});

test("Enzyme.mount through a default import is read, and the import is kept", async () => {
  const input = `import Enzyme from 'enzyme';\nit('x', () => {\n  const w = Enzyme.mount(<p>x</p>);\n  w.text();\n});\n`;
  const out = await migrate({ "package.json": ENZYME3, "src/a.test.js": input }, "src/a.test.js");
  assert.equal(out.migrated, false);
  assert.match(out.left!, /Enzyme API other than mount\/shallow: default/);
});

test("a local Error keeps the exactly-one checks from moving", async () => {
  const input = `import { mount } from 'enzyme';\nclass Error {}\nit('x', () => {\n  const w = mount(<p>x</p>);\n  w.find('p').text();\n});\n`;
  const out = await migrate({ "package.json": ENZYME3, "src/a.test.js": input }, "src/a.test.js");
  assert.equal(out.migrated, false);
  assert.match(out.reasons.join("\n"), /local `Error` shadows the global/);
});

test("state and instance are reported as what blocks the move", async () => {
  const input = `import { mount } from 'enzyme';\nit('x', () => {\n  const w = mount(<Counter />);\n  expect(w.state('n')).toBe(0);\n});\n`;
  const out = await migrate({ "package.json": ENZYME3, "src/a.test.js": input }, "src/a.test.js");
  assert.match(out.left!, /w \(line 3\): a use of the wrapper has no DOM equivalent/);
});
