// Bindings, renders, wrapper chains, selectors, adapter setup, edits, the version check.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, ENZYME3 } from "./helpers.ts";

const spec = `import React from "react";
import Enzyme, { mount as attach, shallow } from "enzyme";
const { render } = require("enzyme");

describe("Panel", () => {
  let wrapper;
  beforeEach(() => {
    wrapper = attach(<Panel title="x" />, { attachTo: document.body });
  });
  it("reads", () => {
    expect(wrapper.find("button.primary").first().text()).toBe("Go");
    wrapper.find(Button).simulate("click");
    expect(wrapper.state("open")).toBe(true);
    wrapper.setProps({ title: "y" });
    expect(wrapper.find({ role: "dialog" }).length).toBe(1);
    helper(wrapper);
  });
  it("shallow", () => {
    const shallowWrapper = shallow(<div><p className="a">Hi</p>{items}</div>);
    expect(shallowWrapper.instance()).toBeNull();
    const html = render(<span />);
    const deep = Enzyme.mount(<Panel />);
    (() => { const shallowWrapper = 1; return shallowWrapper; })();
  });
});
`;

test("bindings: named, aliased, default and required", async () => {
  const out = await query({ "package.json": ENZYME3, "src/panel.test.js": spec }, "src/panel.test.js", `return ez.findImports(root).map((i) => [i.name, i.local, i.style]);`);
  assert.deepEqual(out, [
    ["default", "Enzyme", "import"],
    ["mount", "attach", "import"],
    ["shallow", "shallow", "import"],
    ["render", "render", "require"],
  ]);
});

test("renders with their element facts and wrapper variables", async () => {
  const out = await query(
    { "package.json": ENZYME3, "src/panel.test.js": spec },
    "src/panel.test.js",
    `return ez.findRenders(root).map((r) => [r.api, r.calleeNode.text(), r.element?.name, r.element?.hostOnly, r.element?.dynamicChildren, r.options, r.binding?.nameNode.text() ?? null, r.binding?.assigned ?? null]);`,
  );
  assert.deepEqual(out, [
    ["mount", "attach", "Panel", false, false, ["attachTo"], "wrapper", true],
    ["shallow", "shallow", "div", true, true, null, "shallowWrapper", false],
    ["render", "render", "span", true, false, null, "html", false],
    ["mount", "Enzyme.mount", "Panel", false, false, null, "deep", false],
  ]);
});

test("wrapper uses: chains by category, selectors, escapes, shadowing", async () => {
  const out = await query(
    { "package.json": ENZYME3, "src/panel.test.js": spec },
    "src/panel.test.js",
    `return ez.findWrapperUses(root).map((u) => [u.ref.text(), u.written, u.escapes, u.steps.map((s) => s.method + ":" + s.category + (s.selector ? ":" + s.selector.kind : "")).join(" ")]);`,
  );
  assert.deepEqual(out, [
    ["wrapper", true, false, ""],
    ["wrapper", false, false, "find:traversal:css first:traversal text:read"],
    ["wrapper", false, false, "find:traversal:component simulate:action"],
    ["wrapper", false, false, "state:implementation"],
    ["wrapper", false, false, "setProps:action"],
    ["wrapper", false, false, "find:traversal:props length:read"],
    ["wrapper", false, true, ""],
    ["shallowWrapper", false, false, "instance:implementation"],
  ]);
});

test("the same uses through jssg's semantic analysis (.tsx) as through the syntactic fallback (JSX in .js)", async () => {
  const body = `return ez.findWrapperUses(root).map((u) => [u.ref.range().start.line, u.steps.map((s) => s.method).join(".")]);`;
  const js = await query({ "package.json": ENZYME3, "src/panel.test.js": spec }, "src/panel.test.js", body);
  const tsx = await query({ "package.json": ENZYME3, "src/panel.test.tsx": spec }, "src/panel.test.tsx", body);
  assert.deepEqual(tsx, js);
});

test("implementation uses: state, instance", async () => {
  const out = await query(
    { "package.json": ENZYME3, "src/panel.test.js": spec },
    "src/panel.test.js",
    `return ez.findImplementationUses(root).map((u) => [u.step.method, u.render?.api, u.step.node.range().start.line + 1]);`,
  );
  assert.deepEqual(out, [
    ["state", "mount", 13],
    ["instance", "shallow", 20],
  ]);
});

test("selectors: CSS compounds, display names, prop attributes, components, props", async () => {
  const out = await query(
    { "package.json": ENZYME3, "src/a.test.js": "x;\n" },
    "src/a.test.js",
    `const n = root;
     const read = (s) => { const p = ez.parseSelectorText(s, n); return p.kind === "css" ? [p.compounds.map((c) => [c.type, c.component, c.ids, c.classes, c.attributes.map((a) => a.name + (a.op ?? "") + (a.valueKind ?? ""))]), p.combinators, p.domEquivalent, ez.isHostTypeOnly(p)] : [p.kind, p.reason]; };
     return ["button.primary", "#heading", '[data-testid="main"]', "div > input", "Foo", "Foo.Bar span", "[count=3]", "li:first-child", "a, b", "%"].map(read);`,
  );
  assert.deepEqual(out, [
    [[["button", false, [], ["primary"], []]], [], true, true],
    [[[null, false, ["heading"], [], []]], [], true, false],
    [[[null, false, [], [], ["data-testid=string"]]], [], true, false],
    [[["div", false, [], [], []], ["input", false, [], [], []]], [">"], true, true],
    [[["Foo", true, [], [], []]], [], false, false],
    [[["Foo.Bar", true, [], [], []], ["span", false, [], [], []]], [" "], false, false],
    [[[null, false, [], [], ["count=number"]]], [], false, false],
    [[["li", false, [], [], []]], [], false, true],
    ["unknown", "selector lists aren't read"],
    ["unknown", 'unexpected "%" at 0'],
  ]);
});

test("adapter setup: configure, adapter imports, setup files", async () => {
  const setup = `import Enzyme from "enzyme";\nimport Adapter from "@wojtekmaj/enzyme-adapter-react-17";\nEnzyme.configure({ adapter: new Adapter(), disableLifecycleMethods: true });\n`;
  const out = await query(
    { "package.json": ENZYME3, "src/setupTests.js": setup },
    "src/setupTests.js",
    `const c = ez.findConfigureCalls(root)[0]; return { adapters: ez.findAdapterImports(root).map((a) => [a.module, a.local, a.rendererMajor]), options: c.options, adapter: c.adapter?.module, setup: ez.isSetupFile(root), project: ez.projectOf(root).adapters };`,
  );
  assert.deepEqual(out, {
    adapters: [["@wojtekmaj/enzyme-adapter-react-17", "Adapter", 17]],
    options: ["adapter", "disableLifecycleMethods"],
    adapter: "@wojtekmaj/enzyme-adapter-react-17",
    setup: true,
    project: [{ name: "enzyme-adapter-react-16", range: "^1.15.8", rendererMajor: 16 }],
  });
});

test("a local configure or mount isn't Enzyme's", async () => {
  const file = `const { configure } = require("./local");\nconst mount = () => null;\nconfigure({});\nmount(<A />);\n`;
  const out = await query({ "package.json": ENZYME3, "src/a.test.js": file }, "src/a.test.js", `return [ez.findConfigureCalls(root).length, ez.findRenders(root).length, ez.findImports(root).length];`);
  assert.deepEqual(out, [0, 0, 0]);
});

test("removeBindings and removeConfigure", async () => {
  const file = `import Enzyme, { mount, shallow } from "enzyme";\nconst { configure, render } = require("enzyme");\nconfigure({ adapter });\nmount(<A />);\n`;
  const out = await edit(
    { "package.json": ENZYME3, "src/a.test.js": file },
    "src/a.test.js",
    `const imports = ez.findImports(root);
     const pick = (...names) => imports.filter((i) => names.includes(i.local));
     return [...ez.removeBindings(pick("shallow", "Enzyme")), ...ez.removeBindings(pick("configure", "render")), ...ez.findConfigureCalls(root).flatMap(ez.removeConfigure)];`,
  );
  assert.equal(out["src/a.test.js"], `import { mount } from "enzyme";\n\n\nmount(<A />);\n`);
});

test("the version check names the declared range", async () => {
  const out = await error(
    { "package.json": JSON.stringify({ devDependencies: { enzyme: "^2.9.1" } }), "src/a.test.js": `import { mount } from "enzyme";\n` },
    "src/a.test.js",
    `return ez.findRenders(root);`,
  );
  assert.match(out, /declares enzyme \^2\.9\.1, not Enzyme 3/);
  const off = await query({ "package.json": JSON.stringify({ devDependencies: { enzyme: "^2.9.1" } }), "src/a.test.js": `import { mount } from "enzyme";\n` }, "src/a.test.js", `return ez.findImports(root).length;`, { checkVersion: false });
  assert.equal(off, 1);
});
