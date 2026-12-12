// Doubles, sandboxes, behaviors, uses and restores.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, SINON19 } from "./helpers.ts";

const file = `import sinon, { stub as makeStub, fake } from "sinon";
const sb = sinon.createSandbox();
let later;
const read = sinon.stub().resolves({ ok: true });
const get = makeStub(service, "get").withArgs(1).returns(2);
const spied = sb.spy(console, "log");
const f = fake.returns(3);
later = sinon.stub(db, "query");
sinon.replace(config, "env", "test");
this.clock = sinon.stub(Date, "now");
const whole = sinon.stub(api);
`;

test("doubles: kind, sandbox, target, behaviors and binding", async () => {
  const out = await query(
    { "package.json": SINON19, "test/a.js": file },
    "test/a.js",
    `return st.findDoubles(root).map((d) => [d.kind, d.api, d.sandbox, d.target?.text() ?? null, d.property, d.behaviors.map((b) => b.method).join("."), d.binding?.text() ?? null, d.bindingKind, d.needsRestore, d.wholeObject]);`,
  );
  assert.deepEqual(out, [
    ["stub", "sinon.stub", -1, null, null, "resolves", "read", "const", false, false],
    ["stub", "makeStub", -1, "service", "get", "withArgs.returns", "get", "const", true, false],
    ["spy", "sb.spy", 0, "console", "log", "", "spied", "const", true, false],
    ["fake", "fake.returns", -1, null, null, "returns", "f", "const", false, false],
    ["stub", "sinon.stub", -1, "db", "query", "", "later", "assign", true, false],
    ["replace", "sinon.replace", -1, "config", "env", "", null, null, true, false],
    ["stub", "sinon.stub", -1, "Date", "now", "", null, "member", true, false],
    ["stub", "sinon.stub", -1, "api", null, "", "whole", "const", true, true],
  ]);
});

test("restores: own, through the target, sandbox and default", async () => {
  const restored = file + `afterEach(() => {\n  get.restore();\n  db.query.restore();\n  sb.restore();\n});\n`;
  const out = await query(
    { "package.json": SINON19, "test/a.js": restored },
    "test/a.js",
    `const r = st.findRestores(root); return { restores: r.map((x) => [x.kind, x.double, x.sandbox]), unrestored: st.findUnrestored(root).map((d) => d.target.text() + "." + (d.property ?? "*")) };`,
  );
  assert.deepEqual(out, {
    restores: [["double", 1, null], ["double", 4, null], ["sandbox", null, 0]],
    unrestored: ["config.env", "Date.now", "api.*"],
  });
  const all = await query({ "package.json": SINON19, "test/a.js": file + `afterEach(() => sinon.restore());\n` }, "test/a.js", `return st.findUnrestored(root).length;`);
  assert.equal(all, 1); // sb.spy: its sandbox is never restored
  const passed = await query({ "package.json": SINON19, "test/a.js": file + `afterEach(sinon.restore);\nafterEach(sb.restore);\n` }, "test/a.js", `return [st.findRestores(root).map((x) => [x.node.text(), x.kind]), st.findUnrestored(root).length];`);
  assert.deepEqual(passed, [[["sinon.restore", "default"], ["sb.restore", "sandbox"]], 0]);
});

test("uses of a double: calls, behaviors, history, assertions, restores", async () => {
  const src = `const sinon = require("sinon");
it("x", () => {
  const s = sinon.stub(obj, "m");
  s.returns(1);
  s();
  if (s.calledOnce) s.resetHistory();
  sinon.assert.calledWith(s, 2);
  helper(s);
  s.restore();
  { const s = 1; s; }
});
`;
  const out = await query(
    { "package.json": SINON19, "test/a.js": src },
    "test/a.js",
    `const d = st.findDoubles(root)[0]; return st.usesOf(d, root).map((u) => [u.method, u.category]);`,
  );
  assert.deepEqual(out, [
    ["returns", "behavior"],
    [null, "call"],
    ["calledOnce", "history"],
    ["resetHistory", "reset"],
    [null, "assertion"],
    [null, "other"],
    ["restore", "restore"],
  ]);
});

test("bindings: default, named, required; findUses", async () => {
  const src = `const { stub, createSandbox: box } = require("sinon");\nconst sb = box();\nconst a = stub();\nconst b = sb.stub(o, "x");\nsb.restore();\n`;
  const out = await query(
    { "package.json": SINON19, "test/a.js": src },
    "test/a.js",
    `return { imports: st.findImports(root).map((i) => [i.name, i.local, i.kind]), uses: st.findUses(root).map((u) => [u.node.text(), u.name, u.double, u.sandbox, u.restore]) };`,
  );
  assert.deepEqual(out, {
    imports: [["stub", "stub", "require"], ["createSandbox", "box", "require"]],
    uses: [["box", "createSandbox", null, 0, null], ["stub", "stub", 0, null, null]],
  });
});

test("ensureImports and the version check", async () => {
  const out = await edit({ "package.json": SINON19, "test/a.js": `import { stub } from "sinon";\n` }, "test/a.js", `return st.ensureImports(root, ["spy", "restore"]);`);
  assert.equal(out["test/a.js"], `import { stub, spy, restore } from "sinon";\n`);
  const why = await error({ "package.json": JSON.stringify({ devDependencies: { sinon: "^17.0.1" } }), "test/a.js": "" }, "test/a.js", `return st.findDoubles(root);`);
  assert.match(why, /declares sinon \^17\.0\.1, not Sinon 19/);
});
