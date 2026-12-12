// jest: uses, module mocks, timers, types.
import assert from "node:assert/strict";
import { test } from "node:test";
import { error, query, JEST29 } from "./helpers.ts";

const file = `import { read } from "./db";
import api from "./api";

const mockValue = 1;
const outside = 2;
jest.mock("./db", () => ({ __esModule: true, read: jest.fn(), n: mockValue, m: outside }));
jest.mock("./api", () => {
  const actual = jest.requireActual("./api");
  return { ...actual, get: jest.fn() };
});
jest.mock("virtual-thing", () => ({}), { virtual: true });
jest.mock("./auto");

describe("x", () => {
  let spy: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: 20, doNotFake: ["nextTick"] });
    spy = jest.spyOn(console, "log");
  });
  afterEach(() => { jest.useRealTimers(); jest.resetAllMocks(); });
  it("runs", () => {
    jest.advanceTimersByTime(10);
    jest.useFakeTimers({ legacyFakeTimers: true });
    if (read) jest.doMock("./late");
  });
});
`;

test("jest uses with method and category, types included", async () => {
  const uses = await query({ "package.json": JEST29, "src/a.test.ts": file }, "src/a.test.ts", `return jt.findJestUses(root).map((u) => [u.method, u.category, u.inType]);`);
  assert.deepEqual(uses, [
    ["mock", "module", false],
    ["fn", "mock-function", false],
    ["mock", "module", false],
    ["requireActual", "module", false],
    ["fn", "mock-function", false],
    ["mock", "module", false],
    ["mock", "module", false],
    [null, "unknown", true],
    ["useFakeTimers", "timers", false],
    ["spyOn", "mock-function", false],
    ["useRealTimers", "timers", false],
    ["resetAllMocks", "mock-state", false],
    ["advanceTimersByTime", "timers", false],
    ["useFakeTimers", "timers", false],
    ["doMock", "module", false],
  ]);
});

test("module mocks: factories, exports, esModule, requireActual, virtual, captures", async () => {
  const mocks = await query(
    { "package.json": JEST29, "src/a.test.ts": file },
    "src/a.test.ts",
    `return jt.findModuleMocks(root).map((m) => ({
       method: m.method, module: m.module, top: m.topLevel, factory: !!m.factory, virtual: m.virtual, esModule: m.esModule,
       exports: m.exports?.map((e) => e.name) ?? null, requireActuals: m.requireActuals.length,
       captures: m.captures.map((c) => c.text()), illegal: m.illegalCaptures.map((c) => c.text()),
     }));`,
  );
  assert.deepEqual(mocks, [
    { method: "mock", module: "./db", top: true, factory: true, virtual: false, esModule: true, exports: ["__esModule", "read", "n", "m"], requireActuals: 0, captures: ["mockValue", "outside"], illegal: ["outside"] },
    { method: "mock", module: "./api", top: true, factory: true, virtual: false, esModule: false, exports: null, requireActuals: 1, captures: [], illegal: [] },
    { method: "mock", module: "virtual-thing", top: true, factory: true, virtual: true, esModule: false, exports: [], requireActuals: 0, captures: [], illegal: [] },
    { method: "mock", module: "./auto", top: true, factory: false, virtual: false, esModule: false, exports: null, requireActuals: 0, captures: [], illegal: [] },
    { method: "doMock", module: "./late", top: false, factory: false, virtual: false, esModule: false, exports: null, requireActuals: 0, captures: [], illegal: [] },
  ]);
});

test("timers: modern and legacy, options and unknown options", async () => {
  const out = await query(
    { "package.json": JEST29, "src/a.test.ts": file },
    "src/a.test.ts",
    `return jt.findTimerCalls(root).map((t) => [t.method, t.mode, t.options ?? null, t.unknownOptions]);`,
  );
  assert.deepEqual(out, [
    ["useFakeTimers", "modern", { advanceTimers: 20, doNotFake: ["nextTick"] }, []],
    ["useRealTimers", null, null, []],
    ["advanceTimersByTime", null, null, []],
    ["useFakeTimers", "legacy", { legacyFakeTimers: true }, []],
  ]);
});

test("the config's fakeTimers.legacyFakeTimers makes a bare useFakeTimers legacy", async () => {
  const out = await query(
    { "package.json": JSON.stringify({ devDependencies: { jest: "29.7.0" }, jest: { fakeTimers: { legacyFakeTimers: true } } }), "src/a.test.js": `jest.useFakeTimers();\n` },
    "src/a.test.js",
    `return [jt.configOf(root).format, jt.findTimerCalls(root).map((t) => t.mode)];`,
  );
  assert.deepEqual(out, ["package.json", ["legacy"]]);
});

test("a local jest isn't Jest's", async () => {
  const out = await query({ "package.json": JEST29, "src/a.test.js": `const jest = { fn() {} };\njest.fn();\n` }, "src/a.test.js", `return jt.findJestUses(root).length;`);
  assert.equal(out, 0);
});

for (const declaration of [
  `import { jest } from "./fake-jest.js";`,
  `import { fake as jest } from "./fake-jest.js";`,
  `import jest from "./fake-jest.js";`,
  `import * as jest from "./fake-jest.js";`,
]) {
  test(`a local module's jest isn't Jest's: ${declaration}`, async () => {
    const out = await query({
      "package.json": JEST29,
      "src/a.test.js": `${declaration}\ntest("real test", () => jest.fn());\n`,
      "src/fake-jest.js": `export const jest = { fn() {} };\nexport const fake = jest;\nexport default jest;\nexport const fn = jest.fn;\n`,
    }, "src/a.test.js", `return [jt.findJestUses(root).length, jt.findTests(root).map((c) => c.title)];`);
    assert.deepEqual(out, [0, ["real test"]]);
  });
}

test("an imported name aliased away doesn't shadow a Jest global", async () => {
  const out = await query({
    "package.json": JEST29,
    "src/a.test.js": `import { jest as fake } from "./fake-jest.js";\nfake.fn(); jest.fn();\n`,
    "src/fake-jest.js": `export const jest = { fn() {} };\n`,
  }, "src/a.test.js", `return jt.findJestUses(root).map((u) => u.call?.text());`);
  assert.deepEqual(out, ["jest.fn()"]);
});

test("version checks", async () => {
  const old = { "package.json": JSON.stringify({ devDependencies: { jest: "^27.5.1" } }), "src/a.test.js": `it("x", () => {});\n` };
  assert.match(await error(old, "src/a.test.js", `return jt.findTests(root).length;`), /declares jest \^27\.5\.1, not Jest 29/);
  assert.equal(await query(old, "src/a.test.js", `return jt.findTests(root).length;`, { checkVersion: false }), 1);
  assert.match(await error({ "package.json": "{}", "src/a.test.js": "" }, "src/a.test.js", `return jt.findTests(root).length;`), /nothing at or above src\/a.test.js declares jest/);
  const configOnly = await query({ "jest.config.cjs": `module.exports = {};\n`, "src/a.test.js": `it("x", () => {});\n` }, "src/a.test.js", `return [jt.projectOf(root), jt.findTests(root).length];`);
  assert.deepEqual(configOnly, [{ dir: ".", manifest: null, version: null, configFiles: ["jest.config.cjs"], packageJsonConfig: false }, 1]);
});
