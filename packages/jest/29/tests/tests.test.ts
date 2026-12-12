// Suites, tests, hooks, focus and skip markers, assertions, globals.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, query, JEST29 } from "./helpers.ts";

const suite = `describe("math", () => {
  beforeEach(() => jest.clearAllMocks());
  it("adds", () => expect(1 + 1).toBe(2));
  fit("focused", () => expect({ a: 1 }).toMatchSnapshot());
  xit("skipped", () => {});
  test.only("only", () => {});
  it.todo("later");
  xdescribe("off", () => {
    test.each([[1], [2]])("row %i", async (n) => {
      await expect(Promise.reject(n)).rejects.toBe(n);
    });
  });
  it.failing("fails", () => { throw new Error(); });
});
`;

test("reads Jest's injected globals: suites, tests, hooks, fit/xit, modifiers", async () => {
  const calls = await query(
    { "package.json": JEST29, "src/math.test.js": suite },
    "src/math.test.js",
    `return jt.findTestCalls(root).map((c) => [c.kind, c.api, c.modifiers.join("."), c.title, c.focused, c.skipped, c.parent]);`,
  );
  assert.deepEqual(calls, [
    ["suite", "describe", "", "math", false, false, null],
    ["hook", "beforeEach", "", null, false, false, 0],
    ["test", "it", "", "adds", false, false, 0],
    ["test", "fit", "", "focused", true, false, 0],
    ["test", "xit", "", "skipped", false, true, 0],
    ["test", "test", "only", "only", true, false, 0],
    ["test", "it", "todo", "later", false, true, 0],
    ["suite", "xdescribe", "", "off", false, true, 0],
    ["test", "test", "each", "row %i", false, false, 7],
    ["test", "it", "failing", "fails", false, false, 0],
  ]);
});

test("assertions with their test, and snapshot matchers", async () => {
  const out = await query(
    { "package.json": JEST29, "src/math.test.js": suite },
    "src/math.test.js",
    `const calls = jt.findTestCalls(root); return jt.findAssertions(root).map((a) => [a.matcher, a.promise, a.snapshot, calls[a.owner].title]);`,
  );
  assert.deepEqual(out, [
    ["toBe", null, false, "adds"],
    ["toMatchSnapshot", null, true, "focused"],
    ["toBe", "rejects", false, "row %i"],
  ]);
});

test("@jest/globals imports, aliases and injectGlobals: false", async () => {
  const file = `import { describe as d, it, expect, jest } from "@jest/globals";\nd("s", () => { it("t", () => expect(jest.fn()).toBeDefined()); test("global", () => {}); });\n`;
  const config = `module.exports = { injectGlobals: false };\n`;
  const out = await query(
    { "package.json": JEST29, "jest.config.js": config, "src/a.test.ts": file },
    "src/a.test.ts",
    `return { globals: jt.globalsEnabled(root), imports: jt.findImports(root).map((i) => i.name + ":" + i.local), apis: jt.findTestCalls(root).map((c) => c.api) };`,
  );
  assert.deepEqual(out, { globals: false, imports: ["describe:d", "it:it", "expect:expect", "jest:jest"], apis: ["describe", "it"] });
});

test("unfocus and unskip", async () => {
  const out = await edit(
    { "package.json": JEST29, "src/math.test.js": suite },
    "src/math.test.js",
    `return [...jt.findFocused(root).flatMap(jt.unfocus), ...jt.findSkipped(root).flatMap(jt.unskip)];`,
  );
  const text = out["src/math.test.js"]!;
  assert.match(text, /  it\("focused"/);
  assert.match(text, /  it\("skipped"/);
  assert.match(text, /  test\("only"/);
  assert.match(text, /  it\.todo\("later"/);
  assert.match(text, /  describe\("off"/);
});

test("JSX in a .js test file: tests and shadowed globals read through the syntactic fallback", async () => {
  const file = `import { it as check } from "@jest/globals";\nit("renders", () => { const el = <A />; expect(el).toBeTruthy(); });\ncheck("aliased", () => {});\nfunction local(test) { test("not jest", () => {}); }\n`;
  const out = await query({ "package.json": JEST29, "src/a.test.js": file }, "src/a.test.js", `return jt.findTests(root).map((c) => [c.api, c.apiNode.text(), c.title]);`);
  assert.deepEqual(out, [
    ["it", "it", "renders"],
    ["it", "check", "aliased"],
  ]);
});

test("isTestFile follows Jest's default testMatch", async () => {
  const out = await query({ "package.json": JEST29, "src/a.test.js": "" }, "src/a.test.js", `return ["a.test.js", "b.spec.tsx", "__tests__/c.ts", "d.ts", "e.test.mjs"].map(jt.isTestFile);`);
  assert.deepEqual(out, [true, true, true, false, false]);
});
