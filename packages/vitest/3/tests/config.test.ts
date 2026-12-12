// Projects, versions and config files.
import assert from "node:assert/strict";
import { test } from "node:test";
import { error, query, VITEST3 } from "./helpers.ts";

const it = `import { it } from "vitest";\nit("x", () => {});\n`;

test("reads the test block of vitest.config through defineConfig", async () => {
  const out = await query(
    {
      "package.json": VITEST3,
      "vitest.config.ts": `import { defineConfig } from "vitest/config";\nexport default defineConfig({ plugins: [], test: { globals: true, environment: "jsdom", setupFiles: ["./setup.ts"] } });\n`,
      "src/a.test.ts": it,
    },
    "src/a.test.ts",
    `const c = vt.configOf(root);
     return { file: c.file, kind: c.kind, globals: c.globals, options: c.options.map((o) => [o.key, o.staticValue]), project: vt.projectOf(root) };`,
  );
  assert.deepEqual(out, {
    file: "vitest.config.ts",
    kind: "vitest",
    globals: true,
    options: [["globals", true], ["environment", "jsdom"], ["setupFiles", ["./setup.ts"]]],
    project: { dir: ".", manifest: "package.json", version: "3.2.4", configFile: "vitest.config.ts" },
  });
});

test("vite.config with a function config and a named const", async () => {
  const out = await query(
    {
      "package.json": VITEST3,
      "vite.config.mjs": `const config = () => ({ test: { environment: "node" } });\nexport default config;\n`,
      "src/a.test.ts": it,
    },
    "src/a.test.ts",
    `const c = vt.configOf(root); return [c.file, c.kind, c.globals, c.options.map((o) => o.key)];`,
  );
  assert.deepEqual(out, ["vite.config.mjs", "vite", null, ["environment"]]);
});

test("throws for a project on another Vitest major, unless checkVersion is off", async () => {
  const target = { "package.json": JSON.stringify({ devDependencies: { vitest: "^2.1.0" } }), "src/a.test.ts": it };
  assert.match(await error(target, "src/a.test.ts", `return vt.findTests(root).length;`), /declares vitest \^2\.1\.0, not Vitest 3/);
  assert.equal(await query(target, "src/a.test.ts", `return vt.findTests(root).length;`, { checkVersion: false }), 1);
});

test("throws when nothing declares vitest", async () => {
  assert.match(await error({ "package.json": "{}", "src/a.test.ts": it }, "src/a.test.ts", `return vt.findTests(root).length;`), /no package.json at or above src\/a.test.ts declares vitest/);
});

test("findProjects lists packages on Vitest 3", async () => {
  const out = await query(
    { "package.json": VITEST3, "old/package.json": JSON.stringify({ devDependencies: { vitest: "1.6.0" } }), "src/a.test.ts": it },
    "src/a.test.ts",
    `return vt.findProjects().map((p) => p.dir);`,
  );
  assert.deepEqual(out, ["."]);
});

test("isTestFile follows Vitest's default include", async () => {
  const out = await query({ "package.json": VITEST3, "src/a.test.ts": it }, "src/a.test.ts", `return ["a.test.ts", "b.spec.mjs", "c.ts", "__tests__/d.ts"].map(vt.isTestFile);`);
  assert.deepEqual(out, [true, true, false, false]);
});
