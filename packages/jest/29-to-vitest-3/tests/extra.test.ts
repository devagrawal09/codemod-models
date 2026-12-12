// Cases beyond Dot's fixtures: what the models add (shadowing, types), and the script rewrite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { JEST29, migrate } from "./helpers.ts";
import { vitestCommand } from "../workflow.ts";

test("a test file whose jest is a local binding is not Jest's", async () => {
  const input = `const jest = { fn() { return 1; } };\ntest("x", () => jest.fn());\n`;
  const out = await migrate({ "package.json": JEST29, "tests/a.test.js": input }, "tests/a.test.js");
  assert.deepEqual(out, { text: input, left: null });
});

test("jest namespace types are left for you", async () => {
  const input = `let spy: jest.SpyInstance;\ntest("x", () => { spy = jest.spyOn(console, "log"); });\n`;
  const out = await migrate({ "package.json": JEST29, "tests/a.test.ts": input }, "tests/a.test.ts");
  assert.equal(out.left, "Review Jest namespace types, aliasing, or shadowed bindings.");
});

test("globals: vi is imported after a hashbang and directives", async () => {
  const input = `#!/usr/bin/env node\n"use strict";\ntest("x", () => { jest.useFakeTimers(); jest.runAllTimers(); });\n`;
  const out = await migrate({ "package.json": JEST29, "tests/a.test.js": input }, "tests/a.test.js");
  assert.equal(out.text, `#!/usr/bin/env node\n"use strict";\nimport { vi } from "vitest";\ntest("x", () => { vi.useFakeTimers(); vi.runAllTimers(); });\n`);
});

test("test scripts run vitest", () => {
  assert.equal(vitestCommand("jest"), "vitest run");
  assert.equal(vitestCommand("jest --coverage"), "vitest run --coverage");
  assert.equal(vitestCommand("jest --watch"), "vitest");
  assert.equal(vitestCommand("tsc && npx jest --ci"), "tsc && npx vitest run --ci");
  assert.equal(vitestCommand("eslint . --ext .js,jest"), "eslint . --ext .js,jest");
});
