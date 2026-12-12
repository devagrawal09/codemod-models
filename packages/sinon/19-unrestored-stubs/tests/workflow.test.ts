// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const SINON19 = JSON.stringify({ devDependencies: { sinon: "^19.0.5" } });

test("lists doubles of object methods that nothing restores, and edits nothing", async () => {
  const target = {
    "package.json": SINON19,
    "test/a.test.js": `import sinon from "sinon";
describe("a", () => {
  let sb;
  beforeEach(() => { sb = sinon.createSandbox(); });
  it("leaks", () => {
    const get = sinon.stub(service, "get").returns(1);
    sb.spy(console, "log");
    sinon.stub(api);
    const anon = sinon.stub();
  });
  it("restores", () => {
    const put = sinon.stub(service, "put");
    put.restore();
    sinon.stub(db, "query");
    db.query.restore();
  });
});
`,
    "test/b.test.js": `const sinon = require("sinon");
const sb = sinon.createSandbox();
beforeEach(() => { sinon.stub(fs, "readFile"); sb.stub(fs, "writeFile"); });
afterEach(() => sinon.restore());
`,
    "test/c.test.js": `import { stub, restore } from "sinon";\nbeforeEach(() => stub(Date, "now"));\nafterEach(restore); // passed, not called\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(
    out.files.map((f: any) => [f.file, f.unrestored.map((u: any) => `${u.line} ${u.kind} ${u.replaces} ${u.call} ${u.binding} ${u.sandbox}`)]),
    [
      ["test/a.test.js", ["6 stub service.get sinon.stub get default", "7 spy console.log sb.spy null sb", "8 stub api.* sinon.stub null default"]],
      ["test/b.test.js", ["3 stub fs.writeFile sb.stub null sb"]],
    ],
  );
  assert.equal(out.unrestored, 4);
});

test("a project on another Sinon major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { sinon: "^15.0.0" } }), "test/a.js": `const sinon = require("sinon");\nsinon.stub(a, "b");\n` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, []);
});
