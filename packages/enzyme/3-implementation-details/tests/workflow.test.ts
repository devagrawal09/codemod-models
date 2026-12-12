// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const ENZYME3 = JSON.stringify({ devDependencies: { enzyme: "^3.11.0" } });

test("lists state, instance and context reaches per file, and edits nothing", async () => {
  const target = {
    "package.json": ENZYME3,
    "src/counter.test.js": `import { mount, shallow as sh } from "enzyme";
describe("Counter", () => {
  let wrapper;
  beforeEach(() => {
    wrapper = mount(<Counter />);
  });
  it("increments", () => {
    wrapper.instance().increment();
    expect(wrapper.state("count")).toBe(1);
    wrapper.setState({ count: 0 });
  });
  it("reads context", () => {
    const shallowWrapper = sh(<Child />, { context: { theme: "dark" } });
    expect(shallowWrapper.find(Inner).context("theme")).toBe("dark");
  });
});
`,
    "src/clean.test.js": `import { mount } from "enzyme";\nit("dom", () => { const w = mount(<p>state</p>); expect(w.text()).toBe("state"); });\n`,
    "src/local.test.js": `const mount = () => ({ state: () => 1 });\nit("x", () => { const w = mount(); w.state(); });\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(
    out.files.map((f: any) => [f.file, f.reaches.map((r: any) => `${r.line} ${r.method} ${r.wrapper} ${r.render} ${r.call}`)]),
    [
      [
        "src/counter.test.js",
        [
          "8 instance wrapper mount wrapper.instance()",
          '9 state wrapper mount wrapper.state("count")',
          "10 setState wrapper mount wrapper.setState({ count: 0 })",
          '14 context shallowWrapper shallow shallowWrapper.find(Inner).context("theme")',
        ],
      ],
    ],
  );
  assert.equal(out.total, 4);
  assert.deepEqual(out.byMethod, { instance: 1, state: 1, setState: 1, context: 1 });
});

test("a project on another Enzyme major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { enzyme: "^2.9.1" } }), "src/a.test.js": `import { mount } from "enzyme";\nit("x", () => { const w = mount(<A />); w.state(); });\n` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, []);
});
