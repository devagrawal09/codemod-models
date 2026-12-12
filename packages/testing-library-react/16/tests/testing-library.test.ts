// Bindings, renders, queries, container queries, events, jest-dom, roles, builders, the version check.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, RTL16 } from "./helpers.ts";

const spec = `import { render, screen, within, fireEvent as fe, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
const { getByText: byText } = require("@testing-library/dom");

afterEach(cleanup);
it("works", async () => {
  const user = userEvent.setup();
  const view = render(<Form />);
  const { container, getByLabelText } = render(<Other />, { wrapper: Providers });
  expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  expect(view.queryAllByTestId("row")).toHaveLength(2);
  getByLabelText(/name/i);
  await screen.findByText("Done");
  within(screen.getByRole("list")).getAllByRole("listitem");
  byText(container, "x");
  fe.click(screen.getByText("Go"));
  fe(screen.getByText("Go"), new MouseEvent("click"));
  await user.type(getByLabelText("Name"), "Ada");
  userEvent.click(view.container.querySelector("button.primary"));
  container.querySelectorAll("li").length;
  expect(view.getByText("x")).not.toHaveClass("hidden");
});
`;

test("bindings across the four modules, side-effect imports included", async () => {
  const out = await query({ "package.json": RTL16, "src/a.test.jsx": spec }, "src/a.test.jsx", `return tl.findImports(root).map((i) => [i.module, i.name, i.local, i.style]);`);
  assert.deepEqual(out, [
    ["@testing-library/react", "render", "render", "import"],
    ["@testing-library/react", "screen", "screen", "import"],
    ["@testing-library/react", "within", "within", "import"],
    ["@testing-library/react", "fireEvent", "fe", "import"],
    ["@testing-library/react", "cleanup", "cleanup", "import"],
    ["@testing-library/user-event", "default", "userEvent", "import"],
    ["@testing-library/jest-dom", "", "", "import"],
    ["@testing-library/dom", "getByText", "byText", "require"],
  ]);
});

test("renders with their results", async () => {
  const out = await query(
    { "package.json": RTL16, "src/a.test.jsx": spec },
    "src/a.test.jsx",
    `return tl.findRenders(root).map((r) => [r.elementNode.text(), r.options, r.result.kind, r.result.nameNode?.text() ?? null, r.result.properties.map((p) => p.name)]);`,
  );
  assert.deepEqual(out, [
    ["<Form />", null, "variable", "view", []],
    ["<Other />", ["wrapper"], "destructured", null, ["container", "getByLabelText"]],
  ]);
});

test("queries by variant, type and source", async () => {
  const out = await query(
    { "package.json": RTL16, "src/a.test.jsx": spec },
    "src/a.test.jsx",
    `return tl.findQueries(root).map((q) => [q.method, q.variant, q.by, q.source, q.render, q.matcher, q.name, q.awaited, q.scopeNode?.text() ?? null]);`,
  );
  assert.deepEqual(out, [
    ["getByRole", "get", "Role", "screen", null, "button", "Save", false, null],
    ["queryAllByTestId", "queryAll", "TestId", "render", 0, "row", null, false, null],
    ["getByLabelText", "get", "LabelText", "render", 1, null, null, false, null],
    ["findByText", "find", "Text", "screen", null, "Done", null, true, null],
    ["getAllByRole", "getAll", "Role", "within", null, "listitem", null, false, 'screen.getByRole("list")'],
    ["getByRole", "get", "Role", "screen", null, "list", null, false, null],
    ["getByText", "get", "Text", "container", null, "x", null, false, "container"],
    ["getByText", "get", "Text", "screen", null, "Go", null, false, null],
    ["getByText", "get", "Text", "screen", null, "Go", null, false, null],
    ["getByLabelText", "get", "LabelText", "render", 1, "Name", null, false, null],
    ["getByText", "get", "Text", "render", 0, "x", null, false, null],
  ]);
});

test("container queries, events, jest-dom, cleanup", async () => {
  const out = await query(
    { "package.json": RTL16, "src/a.test.jsx": spec },
    "src/a.test.jsx",
    `return {
      containers: tl.findContainerQueries(root).map((c) => [c.method, c.property, c.selector, c.render]),
      events: tl.findEvents(root).map((e) => [e.api, e.event, e.targetNode?.text() ?? null, e.instance, e.awaited]),
      jestDom: tl.findJestDomAssertions(root).map((a) => [a.matcher, a.negated]),
      cleanups: tl.findCleanups(root).length,
      importsJestDom: tl.importsJestDom(root),
    };`,
  );
  assert.deepEqual(out, {
    containers: [
      ["querySelector", "container", "button.primary", 0],
      ["querySelectorAll", "container", "li", 1],
    ],
    events: [
      ["fireEvent", "click", 'screen.getByText("Go")', false, false],
      ["fireEvent", null, 'screen.getByText("Go")', false, false],
      ["userEvent", "type", 'getByLabelText("Name")', true, true],
      ["userEvent", "click", 'view.container.querySelector("button.primary")', false, false],
    ],
    jestDom: [
      ["toBeInTheDocument", false],
      ["toHaveClass", true],
    ],
    cleanups: 0,
    importsJestDom: true,
  });
});

test("a local screen or render isn't Testing Library's", async () => {
  const file = `import { render } from "./test-utils";\nconst screen = { getByText() {} };\nrender(<A />);\nscreen.getByText("x");\n`;
  const out = await query({ "package.json": RTL16, "src/a.test.jsx": file }, "src/a.test.jsx", `return [tl.findRenders(root).length, tl.findQueries(root).length];`);
  assert.deepEqual(out, [0, 0]);
});

test("roles: explicit, implicit, and test-id elements", async () => {
  const file = `const ui = (<div>
  <button data-testid="save">Save</button>
  <a data-testid="home">Home</a>
  <a href="/" data-testid="link">Link</a>
  <input type="checkbox" data-testid="agree" aria-label="Agree" />
  <div role="alert" data-testid="msg">Oops</div>
  <span data-testid="plain">x</span>
  <h2 data-testid={id}>Title</h2>
</div>);
`;
  const out = await query(
    { "package.json": RTL16, "src/a.test.jsx": file },
    "src/a.test.jsx",
    `return { els: tl.findTestIdElements(root).map((e) => [e.tag, e.testId, e.role, e.name]), roles: [tl.roleOf("input", {}), tl.roleOf("input", { type: "hidden" }), tl.roleOf("select", { multiple: true }), tl.roleOf("img", { alt: "" }), tl.roleOf("section", {})] };`,
  );
  assert.deepEqual(out, {
    els: [
      ["button", "save", "button", "Save"],
      ["a", "home", null, "Home"],
      ["a", "link", "link", "Link"],
      ["input", "agree", "checkbox", "Agree"],
      ["div", "msg", "alert", "Oops"],
      ["span", "plain", null, "x"],
    ],
    roles: ["textbox", null, "listbox", "presentation", null],
  });
});

test("builders", async () => {
  const out = await query(
    { "package.json": RTL16, "src/a.test.jsx": "x;\n" },
    "src/a.test.jsx",
    `return [
      tl.importText(["screen", { name: "render", as: "rtlRender" }]),
      tl.importText([{ name: "render", as: "rtlRender" }, "fireEvent"], { style: "require" }),
      tl.renderText("<App />", { optionsText: "{ wrapper }" }),
      tl.queryText({ variant: "get", by: "Role", matcher: "button", optionsText: '{ name: "Save" }' }),
      tl.queryText({ variant: "findAll", by: "Text", matcher: { code: "/row/i" }, on: "view" }),
      tl.fireEventText("change", "input", "{ target: { value: 'x' } }"),
      tl.userEventText("type", "input", ['"Ada"']),
      tl.containerQueryText("view", '[data-testid="main"]', { all: true }),
    ];`,
  );
  assert.deepEqual(out, [
    'import { screen, render as rtlRender } from "@testing-library/react";',
    'const { render: rtlRender, fireEvent } = require("@testing-library/react");',
    "render(<App />, { wrapper })",
    'screen.getByRole("button", { name: "Save" })',
    "view.findAllByText(/row/i)",
    "fireEvent.change(input, { target: { value: 'x' } })",
    'await user.type(input, "Ada")',
    'view.container.querySelectorAll("[data-testid=\\"main\\"]")',
  ]);
});

test("ensureImports: into the existing import, else a new statement after directives", async () => {
  const one = await edit({ "package.json": RTL16, "src/a.test.jsx": `import { render } from "@testing-library/react";\nrender(<A />);\n` }, "src/a.test.jsx", `return tl.ensureImports(root, ["screen", "render"]);`);
  assert.equal(one["src/a.test.jsx"], `import { render, screen } from "@testing-library/react";\nrender(<A />);\n`);
  const two = await edit({ "package.json": RTL16, "src/a.test.jsx": `"use strict";\nit("x", () => {});\n` }, "src/a.test.jsx", `return tl.ensureImports(root, [{ name: "render", as: "r" }], { style: "require" });`);
  assert.equal(two["src/a.test.jsx"], `"use strict";\nconst { render: r } = require("@testing-library/react");\nit("x", () => {});\n`);
});

test("the version check names the declared range", async () => {
  const pkg = JSON.stringify({ devDependencies: { "@testing-library/react": "^12.1.5" } });
  const out = await error({ "package.json": pkg, "src/a.test.jsx": `x;\n` }, "src/a.test.jsx", `return tl.findRenders(root);`);
  assert.match(out, /declares @testing-library\/react \^12\.1\.5, not 16/);
  const off = await query({ "package.json": pkg, "src/a.test.jsx": `x;\n` }, "src/a.test.jsx", `return tl.projectOf(root).version;`, { checkVersion: false });
  assert.equal(off, "12.1.5");
});
