// workflow.ts, end to end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const MOCHA10 = JSON.stringify({ devDependencies: { mocha: "^10.8.2" } });

test("lists done callbacks that are async or return a promise, and edits nothing", async () => {
  const target = {
    "package.json": MOCHA10,
    "test/a.js": `describe("db", () => {
  before(async function (done) { await connect(); done(); });
  it("chains", (done) => {
    return load().then(() => done());
  });
  it("wraps", function (cb) { return new Promise((r) => r()).then(cb); });
  it("plain done", (done) => { setTimeout(done, 1); });
  it("returns done()", (done) => done());
  it("async without done", async () => { await load(); });
  it("returns a promise without done", () => Promise.resolve());
});
`,
    "test/b.js": `const { it: check } = require("mocha");\ncheck.only("aliased", async (next) => next());\nconst it = (t, f) => f();\nit("local", async (done) => done());\n`,
  };
  const run = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  const out = run.output as any;
  assert.deepEqual(
    out.files.map((f: any) => [f.file, f.overspecified.map((o: any) => `${o.line} ${o.call} ${o.title} ${o.done}: ${o.why}`)]),
    [
      ["test/a.js", ["2 before null done: async", "3 it chains done: returns load().then(() => done())", "6 it wraps cb: returns new Promise((r) => r()).then(cb)"]],
      ["test/b.js", ["2 check.only aliased next: async"]],
    ],
  );
  assert.equal(out.overspecified, 4);
});

test("a project on another Mocha major is skipped", async () => {
  const run = await runWorkflow(workflow, {
    target: { "package.json": JSON.stringify({ devDependencies: { mocha: "^8.4.0" } }), "test/a.js": `it("x", async (done) => done());\n` },
    host: "quickjs",
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual((run.output as any).files, []);
});
