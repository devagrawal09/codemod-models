// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const RTL16 = JSON.stringify({ devDependencies: { "@testing-library/react": "^16.3.0", "@testing-library/dom": "^10.4.0" } });

test("lists test-id queries with role suggestions, and container reads; edits nothing", async () => {
  const target = {
    "package.json": RTL16,
    "src/form.test.jsx": `import { render, screen, within } from "@testing-library/react";
const Form = () => (
  <form>
    <button data-testid="save">Save</button>
    <span data-testid="hint">Required</span>
    <ul data-testid="items"><li>a</li></ul>
  </form>
);
it("saves", () => {
  const { container, getByTestId } = render(<Form />);
  screen.getByTestId("save");
  getByTestId("hint");
  within(screen.getByRole("form")).queryAllByTestId("items");
  screen.getByTestId("elsewhere");
  container.querySelector("button.primary");
});
`,
    "src/clean.test.jsx": `import { render, screen } from "@testing-library/react";\nit("x", () => { render(<p>x</p>); screen.getByText("x"); });\n`,
    "src/local.test.jsx": `const screen = { getByTestId() {} };\nimport "@testing-library/react";\nscreen.getByTestId("x");\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(out.files, [
    {
      file: "src/form.test.jsx",
      testIds: [
        { line: 11, query: 'screen.getByTestId("save")', testId: "save", suggestion: 'screen.getByRole("button", { name: "Save" })' },
        { line: 12, query: 'getByTestId("hint")', testId: "hint", suggestion: null },
        { line: 13, query: 'within(screen.getByRole("form")).queryAllByTestId("items")', testId: "items", suggestion: 'within(screen.getByRole("form")).queryAllByRole("list")' },
        { line: 14, query: 'screen.getByTestId("elsewhere")', testId: "elsewhere", suggestion: null },
      ],
      containerReads: [{ line: 15, call: 'container.querySelector("button.primary")', selector: "button.primary" }],
    },
  ]);
  assert.deepEqual([out.testIds, out.replaceable, out.containerReads], [4, 2, 1]);
});

test("a project on another major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { "@testing-library/react": "^12.1.5" } }), "src/a.test.jsx": `import { screen } from "@testing-library/react";\nscreen.getByTestId("x");\n` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, []);
});
