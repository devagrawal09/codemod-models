// Flat configs, read and edited.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, ESLINT9 } from "./helpers.ts";

const elements = `const c = es.readConfig(root); return { wrapper: c.wrapper, moduleSyntax: c.moduleSyntax, unreadable: c.unreadable, elements: c.elements.map((e) => ({ kind: e.kind, text: e.node.text().slice(0, 30), files: e.object?.files ?? null, ignores: e.object?.ignores ?? e.globalIgnores, global: e.object?.globalIgnores ?? !!e.globalIgnores, rules: e.object?.rules.map((r) => [r.rule, r.plugin, r.severity, r.options]) ?? null, plugins: e.object?.plugins.map((p) => p.prefix) ?? null, compat: e.compat?.method ?? null })) };`;

test("a CommonJS array of objects, spreads and references", async () => {
  const src = `const js = require("@eslint/js");
const react = require("eslint-plugin-react");
module.exports = [
  { ignores: ["dist/**"] },
  js.configs.recommended,
  ...react.configs.flat.all,
  {
    files: ["**/*.js", ["src/**", "!**/*.test.js"]],
    plugins: { react },
    rules: { semi: 2, quotes: ["error", "single"], "react/jsx-key": "warn", ...extra, dyn: level },
  },
];
`;
  const out = await query({ "package.json": ESLINT9, "eslint.config.js": src }, elements, {}, "eslint.config.js");
  assert.deepEqual(out, {
    wrapper: "array",
    moduleSyntax: "commonjs",
    unreadable: null,
    elements: [
      { kind: "object", text: `{ ignores: ["dist/**"] }`, files: null, ignores: ["dist/**"], global: true, rules: [], plugins: [], compat: null },
      { kind: "reference", text: "js.configs.recommended", files: null, ignores: null, global: false, rules: null, plugins: null, compat: null },
      { kind: "spread", text: "...react.configs.flat.all", files: null, ignores: null, global: false, rules: null, plugins: null, compat: null },
      {
        kind: "object", text: `{\n    files: ["**/*.js", ["src`, files: ["**/*.js", ["src/**", "!**/*.test.js"]], ignores: null, global: false,
        rules: [["semi", null, "error", []], ["quotes", null, "error", ["single"]], ["react/jsx-key", "react", "warn", []], ["dyn", null, null, []]],
        plugins: ["react"], compat: null,
      },
    ],
  });
  const imports = await query({ "package.json": ESLINT9, "eslint.config.js": src }, `return es.readConfig(root).imports.map((b) => [b.local, b.source, b.imported, b.kind]);`, {}, "eslint.config.js");
  assert.deepEqual(imports, [["js", "@eslint/js", "*", "require"], ["react", "eslint-plugin-react", "*", "require"]]);
});

test("defineConfig with globalIgnores and nested arrays; tseslint.config; a named const", async () => {
  const define = `import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
export default defineConfig([
  globalIgnores(["build/"]),
  [js.configs.recommended, { files: ["*.ts"], rules: { "no-console": "off" } }],
]);
`;
  const out = await query({ "package.json": ESLINT9, "eslint.config.mjs": define }, elements, {}, "eslint.config.mjs");
  assert.equal(out.wrapper, "defineConfig");
  assert.equal(out.moduleSyntax, "esm");
  assert.deepEqual(out.elements.map((e: any) => [e.kind, e.ignores, e.global, e.rules]), [
    ["call", ["build/"], true, null],
    ["reference", null, false, null],
    ["object", null, false, [["no-console", null, "off", []]]],
  ]);
  const ts = `import tseslint from "typescript-eslint";\nconst config = tseslint.config({ rules: { semi: 1 } });\nexport default config;\n`;
  const t = await query({ "package.json": ESLINT9, "eslint.config.ts": ts }, elements, {}, "eslint.config.ts");
  assert.deepEqual([t.wrapper, t.elements.map((e: any) => e.rules)], ["tseslint.config", [[["semi", null, "warn", []]]]]);
  const fn = await query({ "package.json": ESLINT9, "eslint.config.js": `export default makeConfig();\n` }, elements, {}, "eslint.config.js");
  assert.equal(fn.unreadable, "the export isn't an array or a defineConfig call: makeConfig()");
});

test("FlatCompat uses", async () => {
  const src = `import { FlatCompat } from "@eslint/eslintrc";
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
export default [
  ...compat.extends("eslint:recommended", "plugin:react/recommended"),
  ...compat.config({ env: { node: true } }),
  compat.env({ browser: true })[0],
];
`;
  const out = await query({ "package.json": ESLINT9, "eslint.config.js": src }, `const c = es.readConfig(root); return { uses: c.compat.map((u) => [u.local, u.options.text(), u.calls.map((k) => [k.method, k.values])]), elements: c.elements.map((e) => [e.kind, e.compat?.method ?? null]) };`, {}, "eslint.config.js");
  assert.deepEqual(out, {
    uses: [["compat", "{ baseDirectory: import.meta.dirname }", [["extends", ["eslint:recommended", "plugin:react/recommended"]], ["config", [{ env: { node: true } }]], ["env", [{ browser: true }]]]]],
    elements: [["spread", "extends"], ["spread", "config"], ["reference", null]],
  });
});

test("which config a file uses, and the version check", async () => {
  const out = await query(
    { "package.json": ESLINT9, "eslint.config.mjs": "export default [];\n", "eslint.config.js": "export default [];\n", "pkg/eslint.config.cjs": "module.exports = [];\n", "pkg/src/a.js": "", "src/b.js": "" },
    `return [es.configFilesIn("."), es.configFor("pkg/src/a.js"), es.configFor("src/b.js"), es.findProjects().map((p) => p.dir)];`,
  );
  assert.deepEqual(out, [["eslint.config.js", "eslint.config.mjs"], "pkg/eslint.config.cjs", "eslint.config.js", ["."]]);
  assert.match(await error({ "package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0" } }), "eslint.config.js": "export default [];\n" }, `return es.readConfig("eslint.config.js");`), /declares eslint \^8\.57\.0, not ESLint 9/);
});

test("appendElement, prependElement, setRule, addIgnores", async () => {
  const src = `module.exports = [\n  { files: ["**/*.js"], rules: { semi: 2 } },\n  { languageOptions: {} },\n];\n`;
  const out = await edit(
    { "package.json": ESLINT9, "eslint.config.js": src },
    `const c = es.readConfig(root);
    const [a, b] = c.elements.map((e) => e.object);
    return [
      ...es.appendElement(c, '{ files: ["*.md"] }'),
      ...es.setRule(a, "quotes", '["error", "single"]'),
      ...es.setRule(b, "no-console", '"warn"'),
      ...es.addIgnores(c, ["dist/"]),
    ];`,
    {},
    "eslint.config.js",
  );
  assert.equal(
    out["eslint.config.js"],
    `module.exports = [\n  { ignores: ["dist/"] },\n  { files: ["**/*.js"], rules: { semi: 2, quotes: ["error", "single"] } },\n  { languageOptions: {}, rules: { "no-console": "warn" } },\n  { files: ["*.md"] },\n];\n`,
  );
  const semi = await edit({ "package.json": ESLINT9, "eslint.config.js": src }, `return es.setRule(es.readConfig(root).elements[0].object, "semi", '"off"');`, {}, "eslint.config.js");
  assert.match(semi["eslint.config.js"]!, /rules: \{ semi: "off" \}/);
  const ignores = await edit(
    { "package.json": ESLINT9, "eslint.config.mjs": `import { globalIgnores } from "eslint/config";\nexport default [globalIgnores(["a/"]), { ignores: ["x"] }];\n` },
    `const c = es.readConfig(root); return es.addIgnores(c, ["a/", "b/"]);`,
    {},
    "eslint.config.mjs",
  );
  assert.equal(ignores["eslint.config.mjs"], `import { globalIgnores } from "eslint/config";\nexport default [globalIgnores(["a/", "b/"]), { ignores: ["x"] }];\n`);
  const empty = await edit({ "package.json": ESLINT9, "eslint.config.js": `export default [];\n` }, `return es.appendElement(es.readConfig(root), "{ rules: {} }");`, {}, "eslint.config.js");
  assert.equal(empty["eslint.config.js"], `export default [\n  { rules: {} },\n];\n`);
});

test("ensureImport: import in ESM, require in CommonJS", async () => {
  const esm = await edit(
    { "package.json": ESLINT9, "eslint.config.mjs": `import js from "@eslint/js";\n\nexport default [js.configs.recommended];\n` },
    `const c = es.readConfig(root); const a = es.ensureImport(c, root, { from: "globals", default: "globals" }); const b = es.ensureImport(c, root, { from: "@eslint/js", default: "x" }); if (b.name !== "js" || b.changes.length) throw new Error("dup"); return a.changes;`,
    {},
    "eslint.config.mjs",
  );
  assert.match(esm["eslint.config.mjs"]!, /^import js from "@eslint\/js";\nimport globals from "globals";\n/);
  const cjs = await edit(
    { "package.json": ESLINT9, "eslint.config.cjs": `"use strict";\nconst js = require("@eslint/js");\n\nmodule.exports = [js.configs.recommended];\n` },
    `const c = es.readConfig(root); return [...es.ensureImport(c, root, { from: "globals", default: "globals" }).changes, ...es.ensureImport(c, root, { from: "eslint/config", name: "defineConfig" }).changes];`,
    {},
    "eslint.config.cjs",
  );
  assert.equal(cjs["eslint.config.cjs"], `"use strict";\nconst js = require("@eslint/js");\nconst globals = require("globals");\nconst { defineConfig } = require("eslint/config");\n\nmodule.exports = [js.configs.recommended];\n`);
});

test("createConfig with FlatCompat", async () => {
  const out = await edit(
    { "package.json": ESLINT9 },
    `return es.createConfig(".", { moduleSyntax: "commonjs", header: ["Legacy comment: keep"], ...model.flatCompatSetup("commonjs"), elements: [model.ignoresText(["**/.*"]), model.compatCallText("config", { env: { node: true } })] });`,
  );
  assert.equal(
    out["eslint.config.js"],
    `// Legacy comment: keep
const { FlatCompat } = require("@eslint/eslintrc");
const js = require("@eslint/js");

const baseDirectory = __dirname;
const compat = new FlatCompat({
  baseDirectory,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

module.exports = [
  { ignores: ["**/.*"] },
  ...compat.config({
    "env": {
      "node": true
    }
  }),
];
`,
  );
  const esm = await edit({ "package.json": ESLINT9 }, `return es.createConfig("pkg", { moduleSyntax: "esm", wrapper: "defineConfig", imports: [{ from: "@eslint/js", default: "js" }], elements: ["js.configs.recommended"] }, "eslint.config.mjs");`);
  assert.equal(esm["pkg/eslint.config.mjs"], `import js from "@eslint/js";\nimport { defineConfig } from "eslint/config";\n\nexport default defineConfig([\n  js.configs.recommended,\n]);\n`);
});
