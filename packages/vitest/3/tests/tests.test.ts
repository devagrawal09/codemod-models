// Suites, tests, hooks, modifiers and assertions.
import assert from "node:assert/strict";
import { test } from "node:test";
import { query, VITEST3 } from "./helpers.ts";

const suite = `import { describe, it, test as t, expect, beforeEach, vi } from "vitest";

describe("math", () => {
  beforeEach(() => vi.clearAllMocks());
  it("adds", () => {
    expect(1 + 1).toBe(2);
    expect(2).not.toBe(3);
  });
  it.only("focused", () => expect({ a: 1 }).toMatchSnapshot());
  t.skip("skipped", () => {});
  it.todo("later");
  describe.concurrent("inner", () => {
    it.each([[1], [2]])("row %i", async (n) => {
      await expect(Promise.resolve(n)).resolves.toBeGreaterThan(0);
    });
    t.skipIf(true)("conditional", () => {});
  });
});

it("throws", () => expect(() => { throw new Error("x"); }).toThrowErrorMatchingInlineSnapshot());
`;

test("reads suites, tests, hooks and their modifiers", async () => {
  const calls = await query(
    { "package.json": VITEST3, "src/math.test.ts": suite },
    "src/math.test.ts",
    `return vt.findTestCalls(root).map((c) => [c.kind, c.api, c.modifiers.join("."), c.title, c.focused, c.skipped, c.each, c.concurrent, c.parent, c.tableNodes.length]);`,
  );
  assert.deepEqual(calls, [
    ["suite", "describe", "", "math", false, false, false, false, null, 0],
    ["hook", "beforeEach", "", null, false, false, false, false, 0, 0],
    ["test", "it", "", "adds", false, false, false, false, 0, 0],
    ["test", "it", "only", "focused", true, false, false, false, 0, 0],
    ["test", "test", "skip", "skipped", false, true, false, false, 0, 0],
    ["test", "it", "todo", "later", false, true, false, false, 0, 0],
    ["suite", "describe", "concurrent", "inner", false, false, false, true, 0, 0],
    ["test", "it", "each", "row %i", false, false, true, false, 6, 1],
    ["test", "test", "skipIf", "conditional", false, false, false, false, 6, 1],
    ["test", "it", "", "throws", false, false, false, false, null, 0],
  ]);
});

test("reads assertions with their test, negation, promise and snapshot matchers", async () => {
  const assertions = await query(
    { "package.json": VITEST3, "src/math.test.ts": suite },
    "src/math.test.ts",
    `const calls = vt.findTestCalls(root);
     return vt.findAssertions(root).map((a) => [a.matcher, a.negated, a.promise, a.snapshot, a.owner === null ? null : calls[a.owner].title]);`,
  );
  assert.deepEqual(assertions, [
    ["toBe", false, null, false, "adds"],
    ["toBe", true, null, false, "adds"],
    ["toMatchSnapshot", false, null, true, "focused"],
    ["toBeGreaterThan", false, "resolves", false, "row %i"],
    ["toThrowErrorMatchingInlineSnapshot", false, null, true, "throws"],
  ]);
});

test("unimported test APIs are Vitest's only with globals on", async () => {
  const file = `describe("a", () => { it("b", () => expect(1).toBe(1)); });\n`;
  const off = await query({ "package.json": VITEST3, "src/a.test.ts": file }, "src/a.test.ts", `return [vt.globalsEnabled(root), vt.findTestCalls(root).length];`);
  assert.deepEqual(off, [false, 0]);
  const on = await query(
    { "package.json": VITEST3, "vitest.config.ts": `import { defineConfig } from "vitest/config";\nexport default defineConfig({ test: { globals: true } });\n`, "src/a.test.ts": file },
    "src/a.test.ts",
    `return [vt.globalsEnabled(root), vt.findTestCalls(root).map((c) => c.api), vt.findAssertions(root).length];`,
  );
  assert.deepEqual(on, [true, ["describe", "it"], 1]);
});

test("a local that shadows a test API isn't Vitest's", async () => {
  const file = `import { it } from "vitest";\nfunction run(it) { it("not a test", () => {}); }\nit("a test", () => {});\n`;
  const titles = await query({ "package.json": VITEST3, "src/a.test.ts": file }, "src/a.test.ts", `return vt.findTests(root).map((c) => c.title);`);
  assert.deepEqual(titles, ["a test"]);
});

test("findFocused and findSkipped", async () => {
  const out = await query(
    { "package.json": VITEST3, "src/math.test.ts": suite },
    "src/math.test.ts",
    `return [vt.findFocused(root).map((c) => c.title), vt.findSkipped(root).map((c) => c.title)];`,
  );
  assert.deepEqual(out, [["focused"], ["skipped", "later"]]);
});

test("expect calls: assertions counts and asymmetric matchers", async () => {
  const file = `import { expect, it } from "vitest";\nit("x", () => { expect.assertions(1); expect({ a: 1 }).toEqual({ a: expect.any(Number) }); });\n`;
  const out = await query({ "package.json": VITEST3, "src/a.test.ts": file }, "src/a.test.ts", `return vt.findExpectCalls(root).map((c) => c.method);`);
  assert.deepEqual(out, ["assertions", "any"]);
});
