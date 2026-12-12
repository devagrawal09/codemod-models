// vi: uses, module mocks, hoisting and timers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { query, VITEST3 } from "./helpers.ts";

const file = `import { vi as v, it, expect } from "vitest";
import { read, write } from "./db";

const mocks = v.hoisted(() => ({ write: v.fn() }));
const outside = 1;
v.mock("./db", () => ({ read: v.fn(), write: mocks.write, n: outside }));
v.mock("./log", async (importOriginal) => ({ ...(await importOriginal()) }));
v.mock("./spy", { spy: true });

it("x", () => {
  v.useFakeTimers({ shouldAdvanceTime: true, now: 10 });
  const spy = v.spyOn(console, "log");
  v.advanceTimersByTime(5);
  if (read) v.doMock("./late");
  expect(spy).not.toHaveBeenCalled();
});
`;

test("finds vi through an alias, with each use's method and category", async () => {
  const uses = await query({ "package.json": VITEST3, "src/a.test.ts": file }, "src/a.test.ts", `return vt.findViUses(root).map((u) => [u.method, u.category, !!u.call]);`);
  assert.deepEqual(uses, [
    ["hoisted", "module", true],
    ["fn", "mock-function", true],
    ["mock", "module", true],
    ["fn", "mock-function", true],
    ["mock", "module", true],
    ["mock", "module", true],
    ["useFakeTimers", "timers", true],
    ["spyOn", "mock-function", true],
    ["advanceTimersByTime", "timers", true],
    ["doMock", "module", true],
  ]);
});

test("module mocks: factories, their exports, captures and placement", async () => {
  const mocks = await query(
    { "package.json": VITEST3, "src/a.test.ts": file },
    "src/a.test.ts",
    `return vt.findModuleMocks(root).map((m) => ({
       method: m.method, module: m.module, top: m.topLevel, factory: !!m.factory,
       importOriginal: m.importOriginal?.text() ?? null, options: m.optionsNode?.text() ?? null,
       exports: m.exports?.map((e) => e.name) ?? null, captures: m.captures.map((c) => c.text()),
     }));`,
  );
  assert.deepEqual(mocks, [
    { method: "mock", module: "./db", top: true, factory: true, importOriginal: null, options: null, exports: ["read", "write", "n"], captures: ["v", "mocks", "outside"] },
    { method: "mock", module: "./log", top: true, factory: true, importOriginal: "importOriginal", options: null, exports: null, captures: [] },
    { method: "mock", module: "./spy", top: true, factory: false, importOriginal: null, options: "{ spy: true }", exports: null, captures: [] },
    { method: "doMock", module: "./late", top: false, factory: false, importOriginal: null, options: null, exports: null, captures: [] },
  ]);
});

test("hoisted values and timer calls", async () => {
  const out = await query(
    { "package.json": VITEST3, "src/a.test.ts": file },
    "src/a.test.ts",
    `return { hoisted: vt.findHoisted(root).map((h) => h.name), timers: vt.findTimerCalls(root).map((t) => [t.method, t.options ?? null]) };`,
  );
  assert.deepEqual(out, {
    hoisted: ["mocks"],
    timers: [["useFakeTimers", { shouldAdvanceTime: true, now: 10 }], ["advanceTimersByTime", null]],
  });
});

test("a local vi isn't Vitest's", async () => {
  const local = `const vi = { fn: () => 1 };\nvi.fn();\n`;
  const out = await query({ "package.json": VITEST3, "src/a.test.ts": local }, "src/a.test.ts", `return vt.findViUses(root).length;`, { globals: true });
  assert.equal(out, 0);
});
