// Suites, tests, hooks, focus and skip markers, the Mocha context and done.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, MOCHA10 } from "./helpers.ts";

const suite = `describe("math", function () {
  before(() => seed());
  beforeEach("reset", function () { this.timeout(500); });
  it("adds", () => add(1, 1));
  it.only("focused", function (done) { setTimeout(done, 1); });
  xit("off", () => {});
  it("pending");
  context.skip("later", () => {
    specify("nested", async function () { const self = this; await self.slow(10); });
  });
  after(async (done) => { return stop(); });
  it("arrow this", () => { function inner() { return this; } inner(); });
});
`;

test("reads Mocha's BDD globals: suites, tests, hooks, modifiers, phases", async () => {
  const calls = await query(
    { "package.json": MOCHA10, "test/math.spec.js": suite },
    "test/math.spec.js",
    `return mt.findTestCalls(root).map((c) => [c.kind, c.api, c.modifiers.join("."), c.title, c.phase, c.focused, c.skipped, c.pending, c.parent]);`,
  );
  assert.deepEqual(calls, [
    ["suite", "describe", "", "math", null, false, false, false, null],
    ["hook", "before", "", null, "beforeAll", false, false, false, 0],
    ["hook", "beforeEach", "", "reset", "beforeEach", false, false, false, 0],
    ["test", "it", "", "adds", null, false, false, false, 0],
    ["test", "it", "only", "focused", null, true, false, false, 0],
    ["test", "xit", "", "off", null, false, true, false, 0],
    ["test", "it", "", "pending", null, false, true, true, 0],
    ["suite", "context", "skip", "later", null, false, true, false, 0],
    ["test", "specify", "", "nested", null, false, false, false, 7],
    ["hook", "after", "", null, "afterAll", false, false, false, 0],
    ["test", "it", "", "arrow this", null, false, false, false, 0],
  ]);
});

test("callbacks: this, done, async and returned values", async () => {
  const out = await query(
    { "package.json": MOCHA10, "test/math.spec.js": suite },
    "test/math.spec.js",
    `return mt.findTestCalls(root).map((c) => [c.title ?? c.api, c.usesFunction, c.context.map((u) => u.member), c.doneNode?.text() ?? null, c.async, c.returned.map((r) => r.text())]);`,
  );
  assert.deepEqual(out, [
    ["math", true, [], null, false, []],
    ["before", false, [], null, false, ["seed()"]],
    ["reset", true, ["timeout"], null, false, []],
    ["adds", false, [], null, false, ["add(1, 1)"]],
    ["focused", true, [], "done", false, []],
    ["off", false, [], null, false, []],
    ["pending", false, [], null, false, []],
    ["later", false, [], null, false, []],
    ["nested", true, [null], null, true, []],
    ["after", false, [], "done", true, ["stop()"]],
    ["arrow this", false, [], null, false, []],
  ]);
});

test("findDoneCallbacks and findContextUses", async () => {
  const out = await query(
    { "package.json": MOCHA10, "test/math.spec.js": suite },
    "test/math.spec.js",
    `return [mt.findDoneCallbacks(root).map((c) => c.title ?? c.api), mt.findContextUses(root).map((c) => c.title)];`,
  );
  assert.deepEqual(out, [["focused", "after"], ["reset", "nested"]]);
});

test("imports, requires, aliases and shadowing", async () => {
  const esm = `import { describe as group, it, afterEach as cleanup } from "mocha";\ngroup("s", () => { cleanup(() => {}); it("t", () => {}); });\nconst inner = (it) => it("not mocha");\n`;
  const out = await query(
    { "package.json": MOCHA10, "test/a.js": esm },
    "test/a.js",
    `return { imports: mt.findImports(root).map((i) => [i.name, i.local, i.kind]), calls: mt.findTestCalls(root).map((c) => c.api), uses: mt.findApiUses(root).map((u) => [u.node.text(), u.api, u.call]) };`,
  );
  assert.deepEqual(out, {
    imports: [["describe", "group", "import"], ["it", "it", "import"], ["afterEach", "cleanup", "import"]],
    calls: ["describe", "afterEach", "it"],
    uses: [["group", "describe", 0], ["cleanup", "afterEach", 1], ["it", "it", 2]],
  });
  const cjs = `const { describe, it: check } = require("mocha");\nconst hook = require("mocha").before;\ndescribe("s", () => { hook(() => {}); check("t", () => {}); });\n`;
  const out2 = await query(
    { "package.json": MOCHA10, "test/b.js": cjs },
    "test/b.js",
    `return { imports: mt.findImports(root).map((i) => [i.name, i.local, i.kind]), calls: mt.findTestCalls(root).map((c) => c.api), opaque: mt.findOpaqueBindings(root).length };`,
  );
  assert.deepEqual(out2, { imports: [["describe", "describe", "require"], ["it", "check", "require"], ["before", "hook", "require"]], calls: ["describe", "before", "it"], opaque: 0 });
});

test("ui: tdd globals from the config, and globals off", async () => {
  const tdd = `suite("s", () => { setup(() => {}); test("t", () => {}); });\ndescribe("not tdd", () => {});\n`;
  const out = await query(
    { "package.json": MOCHA10, ".mocharc.yml": "ui: tdd\n", "test/a.js": tdd },
    "test/a.js",
    `return [mt.uiOf(root), mt.findTestCalls(root).map((c) => [c.api, c.phase])];`,
  );
  assert.deepEqual(out, ["tdd", [["suite", null], ["setup", "beforeEach"], ["test", null]]]);
  const off = await query({ "package.json": MOCHA10, "test/a.js": `it("x", () => {});\n` }, "test/a.js", `return mt.findTestCalls(root).length;`, { globals: false });
  assert.equal(off, 0);
});

test("unfocus and unskip", async () => {
  const out = await edit(
    { "package.json": MOCHA10, "test/math.spec.js": suite },
    "test/math.spec.js",
    `return [...mt.findFocused(root).flatMap(mt.unfocus), ...mt.findSkipped(root).flatMap(mt.unskip)];`,
  );
  const text = out["test/math.spec.js"]!;
  assert.match(text, /  it\("focused"/);
  assert.match(text, /  it\("off"/);
  assert.match(text, /  it\("pending"\)/);
  assert.match(text, /  context\("later"/);
});

test("ensureImports into the mocha import", async () => {
  const out = await edit({ "package.json": MOCHA10, "test/a.js": `import { it } from "mocha";\nit("x", () => {});\n` }, "test/a.js", `return mt.ensureImports(root, ["describe", "before"]);`);
  assert.equal(out["test/a.js"], `import { it, describe, before } from "mocha";\nit("x", () => {});\n`);
});

test("version check", async () => {
  const why = await error({ "package.json": JSON.stringify({ devDependencies: { mocha: "^9.2.0" } }), "test/a.js": `it("x", () => {});\n` }, "test/a.js", `return mt.findTests(root).length;`);
  assert.match(why, /declares mocha \^9\.2\.0, not Mocha 10/);
  const anyway = await query({ "package.json": JSON.stringify({ devDependencies: { mocha: "^9.2.0" } }), "test/a.js": `it("x", () => {});\n` }, "test/a.js", `return mt.findTests(root).length;`, { checkVersion: false });
  assert.equal(anyway, 1);
});
