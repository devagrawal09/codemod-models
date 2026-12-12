// Cases beyond Dot's fixtures: what the models change (scopes, `this`), the
// package.json swap and the script rewrite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MOCHA10, migrate, run } from "./helpers.ts";
import { vitestCommand } from "../workflow.ts";

test("the README example", async () => {
  const input = `import { expect } from 'chai';
import sinon from 'sinon';
describe('client', () => {
  before(() => connect());
  it('reads', async () => {
    const read = sinon.stub().resolves({ ok: true });
    expect(await read()).to.deep.equal({ ok: true });
  });
});
`;
  const out = await migrate({ "package.json": MOCHA10, "test/client.test.js": input }, "test/client.test.js");
  assert.equal(out.text, `import { describe, beforeAll as before, it, vi, expect } from "vitest";

describe('client', () => {
  before(() => connect());
  it('reads', async () => {
    const read = vi.fn().mockResolvedValue({ ok: true });
    expect(await read()).toStrictEqual({ ok: true });
  });
});
`);
});

test("`this` in a nested function isn't the Mocha context", async () => {
  const input = `import { it } from "mocha";\nit("x", () => { const o = { f() { return this; } }; o.f(); });\n`;
  const out = await migrate({ "package.json": MOCHA10, "test/a.js": input }, "test/a.js");
  assert.deepEqual(out, { text: `import { it } from "vitest";\nit("x", () => { const o = { f() { return this; } }; o.f(); });\n`, left: null });
});

test("a parameter named expect isn't Chai's", async () => {
  const input = `import { expect } from "chai";\nit("x", () => { expect(1).to.be.ok; });\nconst check = (expect) => expect.anything;\n`;
  const out = await migrate({ "package.json": MOCHA10, "test/a.js": input }, "test/a.js");
  assert.equal(out.text, `import { it, expect } from "vitest";\nit("x", () => { expect(1).toBeTruthy(); });\nconst check = (expect) => expect.anything;\n`);
});

test("xit and friends keep the file on Mocha", async () => {
  const input = `describe("s", () => { xit("later", () => {}); });\n`;
  const out = await migrate({ "package.json": MOCHA10, "test/a.js": input }, "test/a.js");
  assert.equal(out.left, "Review alternate test interfaces or a mixed runner.");
});

test("a project on another Mocha major is left alone and reported", async () => {
  const target = { "package.json": JSON.stringify({ devDependencies: { mocha: "^9.2.2" } }), "test/a.test.js": `it("x", () => {});\n` };
  const { tree, output } = await run(target);
  assert.deepEqual(tree, target);
  assert.match(output.leftForYou[0].reason, /declares mocha \^9\.2\.2, not Mocha 10/);
});

test("a file left for you keeps Mocha in package.json; a helper still on chai keeps chai", async () => {
  const pkg = JSON.stringify({ scripts: { test: "mocha" }, devDependencies: { mocha: "^10.8.2", chai: "^4.5.0" } });
  const left = await run({
    "package.json": pkg,
    "test/a.test.js": `it("x", () => {});\n`,
    "test/b.test.js": `it("y", function () { this.timeout(10); });\n`,
  });
  assert.equal(left.tree["test/a.test.js"], `import { it } from "vitest";\nit("x", () => {});\n`);
  assert.match(left.tree["test/b.test.js"], /^\/\/ TODO\(mocha-to-vitest\): Review done callbacks/);
  assert.equal(left.tree["package.json"], pkg);
  assert.deepEqual(left.output.leftForYou.map((l: any) => l.file), ["test/b.test.js"]);

  const helper = await run({
    "package.json": pkg,
    "test/a.test.js": `it("x", () => {});\n`,
    "src/assertions.js": `import { assert } from "chai";\nexport const same = (a, b) => assert.deepEqual(a, b);\n`,
  });
  assert.deepEqual(JSON.parse(helper.tree["package.json"]), { scripts: { test: "vitest run" }, devDependencies: { chai: "^4.5.0", vitest: "^3.2.4" } });
});

test(".mocharc: a timeout moves to vitest.config, other options stay with you", async () => {
  const pkg = JSON.stringify({ devDependencies: { mocha: "^10.8.2" } });
  const moved = await run({ "package.json": pkg, ".mocharc.json": `{"spec": "test/**/*.js", "timeout": 5000}`, "test/unit/a.js": `it("x", () => {});\n` });
  assert.equal(moved.tree[".mocharc.json"], undefined);
  assert.match(moved.tree["vitest.config.mjs"], /"include": \[\n\s+"test\/\*\*\/\*\.js"\n\s+\],\n\s+"testTimeout": 5000/);
  const kept = await run({ "package.json": pkg, ".mocharc.yml": `require: ts-node/register\n`, "test/a.test.js": `it("x", () => {});\n` });
  assert.equal(kept.tree["package.json"], pkg);
  assert.match(kept.output.leftForYou[0].reason, /Move \.mocharc options/);
});

test("test scripts run vitest", () => {
  assert.equal(vitestCommand("mocha"), "vitest run");
  assert.equal(vitestCommand("mocha test/ --recursive"), "vitest run test/");
  assert.equal(vitestCommand("mocha --watch"), "vitest");
  assert.equal(vitestCommand("tsc && npx mocha test/unit"), "tsc && npx vitest run test/unit");
  assert.equal(vitestCommand("eslint . --rule mocha"), "eslint . --rule mocha");
});
