// jest.config.* and package.json "jest".
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, query, JEST29 } from "./helpers.ts";

const read = (target: Record<string, string>, file: string) =>
  query({ "package.json": JEST29, "src/a.test.js": "", ...target }, "src/a.test.js", `const c = jt.readConfig(${JSON.stringify(file)}); return { format: c.format, values: c.values, standalone: c.standalone, comments: c.comments, unreadable: c.unreadable, keys: c.options?.map((o) => o.key) ?? null };`);

test("module.exports and export default configs", async () => {
  assert.deepEqual(await read({ "jest.config.js": `// top\nmodule.exports = { testEnvironment: "node", roots: ["<rootDir>/src"] };\n` }, "jest.config.js"), {
    format: "js", values: { testEnvironment: "node", roots: ["<rootDir>/src"] }, standalone: true, comments: ["// top"], unreadable: null, keys: ["testEnvironment", "roots"],
  });
  assert.deepEqual(await read({ "jest.config.mjs": `export default { clearMocks: true };\n` }, "jest.config.mjs"), {
    format: "js", values: { clearMocks: true }, standalone: true, comments: [], unreadable: null, keys: ["clearMocks"],
  });
});

test("a typed const config with ts-jest type imports is standalone", async () => {
  const ts = `import type { Config } from "jest";\nconst config: Config = { preset: "ts-jest" };\nexport default config;\n`;
  assert.deepEqual(await read({ "jest.config.ts": ts }, "jest.config.ts"), { format: "ts", values: { preset: "ts-jest" }, standalone: true, comments: [], unreadable: null, keys: ["preset"] });
});

test("dynamic values and other statements", async () => {
  const dynamic = `const path = require("path");\nmodule.exports = { rootDir: path.resolve(__dirname), clearMocks: true };\n`;
  const out = await read({ "jest.config.js": dynamic }, "jest.config.js");
  assert.equal(out.values, null);
  assert.equal(out.standalone, false);
  assert.equal(out.unreadable, "options that aren't literals");
  assert.deepEqual(out.keys, ["rootDir", "clearMocks"]);
});

test("JSON and package.json configs", async () => {
  assert.deepEqual(await read({ "jest.config.json": `{"testEnvironment":"node"}` }, "jest.config.json"), { format: "json", values: { testEnvironment: "node" }, standalone: true, comments: [], unreadable: null, keys: null });
  const out = await query(
    { "package.json": JSON.stringify({ devDependencies: { jest: "^29.0.0" }, jest: { clearMocks: true } }), "src/a.test.js": "" },
    "src/a.test.js",
    `const c = jt.configOf(root); return [c.file, c.format, c.values];`,
  );
  assert.deepEqual(out, ["package.json", "package.json", { clearMocks: true }]);
});

test("configOf prefers jest.config.* and projectOf lists them", async () => {
  const out = await query(
    { "package.json": JEST29, "jest.config.cjs": `module.exports = {};\n`, "src/a.test.js": "" },
    "src/a.test.js",
    `return [jt.configOf(root).file, jt.projectOf(root).configFiles, jt.findProjects().map((p) => p.dir)];`,
  );
  assert.deepEqual(out, ["jest.config.cjs", ["jest.config.cjs"], ["."]]);
});

test("ensureImports into @jest/globals", async () => {
  const out = await edit({ "package.json": JEST29, "src/a.test.js": `import { it } from "@jest/globals";\nit("x", () => {});\n` }, "src/a.test.js", `return jt.ensureImports(root, ["expect", "jest"]);`);
  assert.equal(out["src/a.test.js"], `import { it, expect, jest } from "@jest/globals";\nit("x", () => {});\n`);
});
