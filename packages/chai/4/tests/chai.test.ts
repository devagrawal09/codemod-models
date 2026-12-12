// Bindings, assertion chains in the three styles, plugins, edits.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, CHAI4 } from "./helpers.ts";

const parts = `return ct.findAssertions(root).map((a) => [a.style, a.subject?.text() ?? null, a.parts.map((p) => p.name + ":" + p.kind + (p.call ? "()" : "")).join(" "), a.flags.join(","), a.negated, a.assertions.length, a.statement]);`;

test("expect chains parsed into chains, flags and assertions", async () => {
  const file = `import { expect as check } from "chai";
check(a).to.equal(1);
check(b, "msg").to.not.be.null;
check(c).to.deep.include({ x: 1 });
check(d).to.include.members([1]);
check(e).to.be.a("string").and.have.lengthOf(2);
check(f).to.eventually.equal(3);
const x = check(g).to.be.true;
`;
  const out = await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", parts);
  assert.deepEqual(out, [
    ["expect", "a", "to:chain equal:assertion()", "", false, 1, true],
    ["expect", "b", "to:chain not:flag be:chain null:assertion", "not", true, 1, true],
    ["expect", "c", "to:chain deep:flag include:assertion()", "deep", false, 1, true],
    ["expect", "d", "to:chain include:flag members:assertion()", "include", false, 1, true],
    ["expect", "e", "to:chain be:chain a:assertion() and:chain have:chain lengthOf:assertion()", "", false, 2, true],
    ["expect", "f", "to:chain eventually:unknown equal:assertion()", "", false, 1, true],
    ["expect", "g", "to:chain be:chain true:assertion", "", false, 1, false],
  ]);
  const message = await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", `return ct.findAssertions(root)[1].message.text();`);
  assert.equal(message, `"msg"`);
});

test("bindings: imports, requires, the module and its members", async () => {
  const file = `const chai = require("chai");
const { expect } = require("chai");
const assertIt = require("chai").assert;
const should = chai.should();
import { use } from "chai";
function local(expect) { expect(1); }
`;
  const out = await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", `return { imports: ct.findImports(root).map((i) => [i.name, i.local, i.kind]), should: ct.shouldEnabled(root), uses: ct.findUses(root).map((u) => [u.node.text(), u.name]) };`);
  assert.deepEqual(out.imports, [
    ["use", "use", "import"],
    ["chai", "chai", "require"],
    ["expect", "expect", "require"],
    ["assert", "assertIt", "require"],
    ["should", "should", "member"],
  ]);
  assert.equal(out.should, true);
  assert.deepEqual(out.uses, [["chai", "chai"]]);
});

test("should chains, should statics, assert calls, chai.expect", async () => {
  const file = `import chai, { assert } from "chai";
chai.should();
value.should.be.ok;
(1).should.not.equal(2);
chai.should().exist(x);
chai.expect(y).to.be.empty;
assert.equal(a, b, "msg");
assert(z);
chai.assert.deepEqual(p, q);
`;
  const out = await query(
    { "package.json": CHAI4, "test/a.js": file },
    "test/a.js",
    `return ct.findAssertions(root).map((a) => [a.style, a.subject?.text() ?? null, a.method, a.parts.map((p) => p.name).join("."), a.negated]);`,
  );
  assert.deepEqual(out, [
    ["should", "value", null, "be.ok", false],
    ["should", "(1)", null, "not.equal", true],
    ["expect", "y", null, "to.be.empty", false],
    ["assert", "a", "equal", "", false],
    ["assert", "z", null, "", false],
    ["assert", "p", "deepEqual", "", false],
  ]);
});

test("should is off until should() is called", async () => {
  const out = await query({ "package.json": CHAI4, "test/a.js": `import { expect } from "chai";\nx.should.equal(1);\n` }, "test/a.js", `return [ct.shouldEnabled(root), ct.findAssertions(root).length];`);
  assert.deepEqual(out, [false, 0]);
  const registered = await query({ "package.json": CHAI4, "test/a.js": `import "chai/register-should";\nx.should.equal(1);\n` }, "test/a.js", `return [ct.shouldEnabled(root), ct.findAssertions(root).length, ct.findOpaqueBindings(root).map((b) => b.kind + ":" + b.module)];`);
  assert.deepEqual(registered, [true, 1, ["side-effect:chai/register-should"]]);
});

test("globals: register-expect and the globals option", async () => {
  const file = `expect(1).to.equal(1);\n`;
  assert.equal(await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", `return ct.findAssertions(root).length;`), 0);
  assert.equal(await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", `return ct.findAssertions(root).length;`, { globals: ["expect"] }), 1);
  assert.equal(await query({ "package.json": CHAI4, "test/a.js": `require("chai/register-expect");\n` + file }, "test/a.js", `return ct.findAssertions(root).length;`), 1);
});

test("plugins and where they come from", async () => {
  const file = `import chai from "chai";
import chaiAsPromised from "chai-as-promised";
const sinonChai = require("sinon-chai");
chai.use(chaiAsPromised);
chai.use(sinonChai);
chai.use(require("chai-string"));
chai.use(function (c, utils) {});
`;
  const out = await query({ "package.json": CHAI4, "test/a.js": file }, "test/a.js", `return ct.findPlugins(root).map((p) => [p.name, p.module]);`);
  assert.deepEqual(out, [
    ["chaiAsPromised", "chai-as-promised"],
    ["sinonChai", "sinon-chai"],
    [`require("chai-string")`, "chai-string"],
    ["function (c, utils) {}", null],
  ]);
});

test("ensureImports and the version check", async () => {
  const out = await edit({ "package.json": CHAI4, "test/a.js": `import { expect } from "chai";\n` }, "test/a.js", `return ct.ensureImports(root, ["assert"]);`);
  assert.equal(out["test/a.js"], `import { expect, assert } from "chai";\n`);
  const why = await error({ "package.json": JSON.stringify({ devDependencies: { chai: "^5.1.0" } }), "test/a.js": "" }, "test/a.js", `return ct.findAssertions(root);`);
  assert.match(why, /declares chai \^5\.1\.0, not Chai 4/);
});
