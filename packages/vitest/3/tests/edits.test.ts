// Edits: imports, vi.mock text, timer options, config files and options.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, VITEST3 } from "./helpers.ts";

test("ensureImports adds names to the vitest import, first by default", async () => {
  const out = await edit(
    { "package.json": VITEST3, "src/a.test.ts": `import { test, expect } from "vitest";\ntest("x", () => {});\n` },
    "src/a.test.ts",
    `return vt.ensureImports(root, ["vi", "expect"]);`,
  );
  assert.equal(out["src/a.test.ts"], `import { vi, test, expect } from "vitest";\ntest("x", () => {});\n`);
  const last = await edit(
    { "package.json": VITEST3, "src/a.test.ts": `import { test } from "vitest";\n` },
    "src/a.test.ts",
    `return vt.ensureImports(root, ["vi"], { position: "last" });`,
  );
  assert.equal(last["src/a.test.ts"], `import { test, vi } from "vitest";\n`);
});

test("ensureImports adds an import statement before the first statement, after directives", async () => {
  const out = await edit(
    { "package.json": VITEST3, "src/a.test.js": `"use strict";\nimport x from "./x";\ntest("x", () => {});\n` },
    "src/a.test.js",
    `return vt.ensureImports(root, ["vi"]);`,
  );
  assert.equal(out["src/a.test.js"], `"use strict";\nimport { vi } from "vitest";\nimport x from "./x";\ntest("x", () => {});\n`);
});

test("ensureImports into a given import statement", async () => {
  const out = await edit(
    { "package.json": VITEST3, "src/a.test.ts": `import { test } from "@jest/globals";\n` },
    "src/a.test.ts",
    `return vt.ensureImports(root, ["vi"], { into: root.find({ rule: { kind: "import_statement" } }) });`,
  );
  assert.equal(out["src/a.test.ts"], `import { vi, test } from "@jest/globals";\n`);
});

test("ensureImports with aliases, and importText", async () => {
  const out = await edit(
    { "package.json": VITEST3, "src/a.test.js": `describe("x", () => { before(() => {}); });\n` },
    "src/a.test.js",
    `return vt.ensureImports(root, ["describe", { name: "beforeAll", as: "before" }, { name: "it", as: "it" }]);`,
  );
  assert.equal(out["src/a.test.js"], `import { describe, beforeAll as before, it } from "vitest";\ndescribe("x", () => { before(() => {}); });\n`);
  const into = await edit(
    { "package.json": VITEST3, "src/a.test.js": `import { beforeAll as before, it } from "vitest";\n` },
    "src/a.test.js",
    `return vt.ensureImports(root, [{ name: "beforeAll", as: "before" }, "beforeAll"]);`,
  );
  assert.equal(into["src/a.test.js"], `import { beforeAll, beforeAll as before, it } from "vitest";\n`);
  assert.equal(await query({ "package.json": VITEST3, "src/a.test.js": `` }, "src/a.test.js", `return vt.importText(["vi", { name: "afterAll", as: "after" }]);`), `import { vi, afterAll as after } from "vitest";`);
});

test("ensureImports refuses names vitest doesn't export", async () => {
  assert.match(await error({ "package.json": VITEST3, "src/a.test.ts": `` }, "src/a.test.ts", `return vt.ensureImports(root, ["jest"]);`), /jest isn't a vitest export/);
});

test("mock call and timer option text", async () => {
  const out = await query({ "package.json": VITEST3, "src/a.test.ts": `` }, "src/a.test.ts", `return [vt.mockCallText("./db", "() => ({ a: 1 })"), vt.mockCallText("./x", undefined, { method: "doMock" }), vt.fakeTimersOptionsText({ loopLimit: "10", now: "0" })];`);
  assert.deepEqual(out, [`vi.mock("./db", () => ({ a: 1 }))`, `vi.doMock("./x")`, `{ loopLimit: 10, now: 0 }`]);
  assert.match(await error({ "package.json": VITEST3, "src/a.test.ts": `` }, "src/a.test.ts", `return vt.fakeTimersOptionsText({ legacyFakeTimers: "true" });`), /unknown fake-timer option legacyFakeTimers/);
});

test("createConfig writes vitest.config.mjs", async () => {
  const out = await edit({ "package.json": VITEST3, "src/a.test.ts": `` }, "src/a.test.ts", `return vt.createConfig("pkg", { globals: true }, { header: ["// kept"] });`);
  assert.equal(out["pkg/vitest.config.mjs"], `// kept\nimport { defineConfig } from "vitest/config";\n\nexport default defineConfig({\n  "test": {\n    "globals": true\n  }\n});\n`);
});

test("setTestOption replaces, adds to test, or adds test", async () => {
  const run = async (config: string) =>
    (await edit({ "package.json": VITEST3, "vitest.config.ts": config, "src/a.test.ts": `` }, "src/a.test.ts", `return vt.setTestOption(vt.configOf(root), "globals", "true");`))["vitest.config.ts"];
  assert.equal(await run(`export default { test: { globals: false } };\n`), `export default { test: { globals: true } };\n`);
  assert.equal(await run(`export default { test: { environment: "node" } };\n`), `export default { test: { environment: "node", globals: true } };\n`);
  assert.equal(await run(`export default { plugins: [] };\n`), `export default { plugins: [], test: { globals: true } };\n`);
});
