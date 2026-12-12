import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow, type FileTree } from "codemod/testing";
import { convertOptions } from "../src/index.ts";
import { vitestCommand } from "../workflow.ts";
import { JEST29, migrate } from "./helpers.ts";

const workflow = new URL("../workflow.ts", import.meta.url);
const entry = "tests/a.test.js";
const globalsOnly = `test("works", () => expect(1).toBe(1));\n`;
const defaultSource = `test("works", () => expect(jest.fn()()).toBeUndefined());\n`;
const manifest = (command = "jest") => JSON.stringify({
  scripts: { test: command },
  devDependencies: { jest: "^29.7.0", "@jest/globals": "^29.7.0" },
});
const fixture = (command?: string, extra?: FileTree) => ({
  "package.json": manifest(command),
  [entry]: defaultSource,
  ...extra,
});
const config = (options: object) => `module.exports = ${JSON.stringify(options)};\n`;

async function run(target: FileTree) {
  const result = await runWorkflow(workflow, { target, host: "quickjs" });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  return {
    changes: result.changes,
    output: result.output as { leftForYou: { file: string; reason: string }[]; packages: string[] },
  };
}

test("B-H1: --watchAll=false is a real single-run command", () => {
  assert.equal(vitestCommand("jest --watchAll=false"), "vitest run");
  assert.equal(vitestCommand("jest --ci --watchAll=false --coverage"), "vitest run --coverage");
  assert.equal(vitestCommand("jest --coverage --watch=false"), "vitest run --coverage");
  assert.equal(vitestCommand("jest --watchAll true"), "vitest");
});

for (const [flag, next] of [
  ["--ci", ""], ["--runInBand", " --no-file-parallelism"], ["-i", " --no-file-parallelism"],
  ["--verbose", " --reporter=verbose"], ["--detectOpenHandles", ""], ["--forceExit", ""],
]) test(`B-H2: ${flag} is translated or dropped`, () => {
  assert.equal(vitestCommand(`tsc && npx jest ${flag}`), `tsc && npx vitest run${next}`);
});

test("B-H2: Jest's regex testPathPattern blocks the dependency swap", async () => {
  const { changes, output } = await run(fixture("jest --testPathPattern=a"));
  assert.deepEqual(changes, {});
  assert.match(output.leftForYou[0].reason, /testPathPattern/);
});

test("B-H3: a default-config project gets Vitest globals even if only Jest globals are used", async () => {
  const { changes, output } = await run(fixture("jest", { [entry]: globalsOnly }));
  assert.match(String(changes["vitest.config.mjs"]), /"globals": true/);
  assert.match(String(changes["package.json"]), /"vitest run"/);
  assert.deepEqual(output.packages, ["."]);
});

test("B-H4: default config and custom roots retain __tests__ and test/spec discovery", async () => {
  const file = "src/__tests__/util.js";
  const { changes } = await run(fixture("jest", { "jest.config.js": config({ roots: ["<rootDir>/src"] }), [file]: globalsOnly }));
  assert.match(String(changes["vitest.config.mjs"]), /src\/\*\*\/__tests__\/\*\*\/\*\.\{js/);
  assert.match(String(changes["vitest.config.mjs"]), /src\/\*\*\/\?\(\*\.\)\+\(spec\|test\)/);
  assert.match(String((convertOptions({}).include as string[])[0]), /^\*\*\/__tests__\//);
  assert.deepEqual(convertOptions({ roots: ["<rootDir>"] }).include, convertOptions({}).include);
  assert.deepEqual(convertOptions({ testMatch: ["custom/*.js"] }).include, ["custom/*.js"]);
});

test("B-H5: a setup file and a helper outside test paths migrate their Jest globals", async () => {
  const { changes, output } = await run(fixture("jest", {
    "jest.config.js": config({ setupFilesAfterEnv: ["<rootDir>/jest.setup.js"] }),
    "jest.setup.js": `jest.spyOn(console, "error").mockImplementation(() => {});\n`,
    "src/test-utils.js": `export const mockFetch = () => jest.fn();\n`,
  }));
  for (const file of ["jest.setup.js", "src/test-utils.js"]) {
    assert.match(String(changes[file]), /import \{ vi \} from "vitest"/);
    assert.doesNotMatch(String(changes[file]), /\bjest\./);
  }
  assert.match(String(changes["vitest.config.mjs"]), /\.\/jest\.setup\.js/);
  assert.deepEqual(output.leftForYou, []);
});

for (const [label, body, reason] of [
  ["B-H6: restoreAllMocks", `const g = jest.fn().mockReturnValue(5); afterEach(() => jest.restoreAllMocks());`, /restoreAllMocks/],
  ["B-H7: mockReset", `const f = jest.fn(() => 1); f.mockReset(); expect(f()).toBeUndefined();`, /mockReset/],
  ["B-H7: mockRestore", `const f = jest.fn(() => 1); f["mockRestore"]();`, /mockRestore/],
  ["B-H8: done test with jest", `test("works", done => setTimeout(() => { jest.fn(); done(); }, 0));`, /done callbacks/],
  ["B-H8: done test without jest", `test("works", (finish) => setTimeout(finish, 0));`, /done callbacks/],
  ["B-H8: done hook", `beforeEach(done => done());`, /done callbacks/],
  ["B-H8: done .each callback", `it.each([[1]])("works", (n, done) => done());`, /done callbacks/],
  ["B-H8: done callback referenced by name", `const run = done => done(); it("works", run);`, /done callbacks/],
  ["B-H10: inline mock snapshot", 'test("works", () => expect({ cb: jest.fn() }).toMatchInlineSnapshot(`{ "cb": [MockFunction], }`));', /inline snapshots/],
  ["B-H11: nextTick", `test("works", () => { jest.useFakeTimers(); const fn = jest.fn(); process.nextTick(fn); jest.runAllTimers(); });`, /fake timers with nextTick/],
  ["B-H11: queueMicrotask", `test("works", () => { jest.useFakeTimers(); queueMicrotask(jest.fn()); });`, /queueMicrotask/],
  ["B-M5: Jest re-export", `export { jest } from "@jest/globals";`, /re-exports/],
] as const) test(label, async () => {
  const { text, left } = await migrate({ "package.json": JEST29, [entry]: body }, entry);
  assert.match(left ?? "", reason);
  assert.ok(text.endsWith(body));
  assert.match(text, /^\/\/ TODO\(jest-to-vitest\): /);
});

test("B-H6: restoreMocks config is left and blocks the swap on repeat runs", async () => {
  const file = "jest.config.js";
  const target = fixture("jest", { [file]: config({ restoreMocks: true }) });
  const { changes, output } = await run(target);
  assert.match(output.leftForYou[0].reason, /restoreMocks/);
  assert.equal(changes["package.json"], undefined);
  assert.equal(changes["vitest.config.mjs"], undefined);
  assert.deepEqual((await run({ ...target, ...changes })).output.leftForYou, output.leftForYou);
});

test("B-H8: .each data parameters and default parameters are not done callbacks", async () => {
  const input = `it.each([[1]])("works", (n) => expect(n).toBe(1));\nit("works", (n = 1) => expect(n).toBe(1));`;
  assert.deepEqual(await migrate({ "package.json": JEST29, [entry]: input }, entry), { text: input, left: null });
});

test("B-H9: the migration doesn't rewrite a local-module jest", async () => {
  const input = `import { jest } from "./fake-jest.js"; test("works", () => expect(jest.fn()()).toBe(1));`;
  const other = `export const jest = { fn: () => () => 1 };`;
  assert.deepEqual(await migrate({ "package.json": JEST29, [entry]: input, "tests/fake-jest.js": other }, entry), { text: input, left: null });
});

test("B-H10: external mock snapshots block migration without changing the suite", async () => {
  const file = "tests/__snapshots__/a.test.js.snap";
  const { changes, output } = await run(fixture("jest", { [file]: "exports[`works 1`] = `[MockFunction]`;\n" }));
  assert.deepEqual(changes, {});
  assert.equal(output.leftForYou[0].file, file);
  assert.match(output.leftForYou[0].reason, /snapshots of mocks/);
});

for (const [command, extra] of [
  ["jest --coverage", {}],
  ["jest", { "jest.config.js": config({ collectCoverage: true }) }],
] as const) test(`B-H12: ${command} with options ${JSON.stringify(extra)} installs coverage`, async () => {
  const { changes } = await run(fixture(command, extra));
  assert.equal(JSON.parse(String(changes["package.json"])).devDependencies["@vitest/coverage-v8"], "^3.2.4");
});

test("B-H12: coverage matches the version of an already pinned Vitest", async () => {
  const { changes } = await run(fixture("jest --coverage", {
    "package.json": JSON.stringify({ scripts: { test: "jest --coverage" }, devDependencies: { jest: "^29.7.0", vitest: "3.2.4" } }),
  }));
  assert.equal(JSON.parse(String(changes["package.json"])).devDependencies["@vitest/coverage-v8"], "3.2.4");
});

for (const [input, expected] of [
  ["cross-env NODE_ENV=test jest --ci", "cross-env NODE_ENV=test vitest run"],
  ["NODE_ENV=test jest", "NODE_ENV=test vitest run"],
  ["yarn jest", "yarn vitest run"],
]) test(`B-H13: ${input} gets a runnable replacement`, () => {
  assert.equal(vitestCommand(input), expected);
});

for (const input of [
  "node --experimental-vm-modules node_modules/jest/bin/jest.js", "jest --config jest.config.js",
  `npm exec -- jest`, `sh -c "echo x && jest"`, `echo "x && jest"`,
]) test(`B-H13: ${input} isn't partially rewritten or stripped of dependencies`, async () => {
  const { changes, output } = await run(fixture(input, { "jest.config.js": config({}) }));
  assert.deepEqual(changes, {});
  assert.match(output.leftForYou[0].reason, /Script "test"/);
});

test("B-H14: root manual automocks prevent the swap", async () => {
  const { changes, output } = await run(fixture("jest", {
    "__mocks__/axios.js": `export default {};`,
    [entry]: `import axios from "axios"; test("works", () => expect(axios).toEqual({}));`,
  }));
  assert.deepEqual(changes, {});
  assert.equal(output.leftForYou[0].file, "__mocks__");
});

test("B-M1: global legacyFakeTimers config leaves a no-argument useFakeTimers for review", async () => {
  const { left } = await migrate({
    "package.json": JEST29, "jest.config.js": config({ fakeTimers: { legacyFakeTimers: true } }),
    [entry]: `jest.useFakeTimers();`,
  }, entry);
  assert.match(left ?? "", /legacy fake timers/);
});

test("B-M2/B-M3: Jest's hook timeout and order are preserved", () => {
  const options = convertOptions({ testTimeout: 30000 });
  assert.equal(options.testTimeout, 30000);
  assert.equal(options.hookTimeout, 30000);
  assert.deepEqual(options.sequence, { hooks: "list" });
  assert.equal(convertOptions({}).hookTimeout, 5000);
});

test("B-M4: an incomplete mock factory is left when another file needs the missing named export", async () => {
  const entry = "src/a.test.ts";
  const source = `import { a } from "./x"; import { service } from "./service"; jest.mock("./x", () => ({ a: jest.fn() }));`;
  const { left } = await migrate({
    "package.json": JEST29, [entry]: source,
    "src/x.ts": `export const a = 1, b = 2;`,
    "src/service.ts": `import { b } from "./x.js"; export const service = () => b;`,
  }, entry);
  assert.match(left ?? "", /mock factory exports used by src\/service\.ts/);
});
