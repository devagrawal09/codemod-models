// Legacy config files, read.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, error, query, ESLINT8 } from "./helpers.ts";

const summary = `const c = es.readConfig(FILE); return { format: c.format, moduleSyntax: c.moduleSyntax, static: c.static, standalone: c.standalone, unreadable: c.unreadable, values: c.values, comments: c.comments, keys: c.options?.map((o) => o.key) ?? null };`;
const read = (target: Record<string, string>, file: string) => query({ "package.json": ESLINT8, ...target }, summary.replace("FILE", JSON.stringify(file)));

test("a literal .eslintrc.js, typed", async () => {
  const js = `// Retain project rules.
module.exports = {
  root: true,
  extends: ['eslint:recommended', 'plugin:react/recommended', 'plugin:@typescript-eslint/recommended', 'standard', 'airbnb/hooks', '@company', './base.js'],
  plugins: ['react', '@typescript-eslint', 'eslint-plugin-import'],
  parser: '@typescript-eslint/parser',
  env: { node: true, es2022: true, browser: false },
  globals: { a: 'readonly', b: true, c: 'writeable', d: 'off', e: false },
  rules: { semi: 2, quotes: ['error', 'single', { avoidEscape: true }], 'react/jsx-key': 'Warn', '@typescript-eslint/no-x': 'off', bad: 7 },
  overrides: [{ files: '*.test.js', excludedFiles: ['fixture.js'], env: { mocha: true }, processor: 'markdown/markdown' }],
  ignorePatterns: 'dist/',
  weird: 1,
};
`;
  const out = await query({ "package.json": ESLINT8, ".eslintrc.js": js }, `const c = es.readConfig(".eslintrc.js").config; return { ...c, overrides: c.overrides.map((o) => ({ files: o.files, excludedFiles: o.excludedFiles, env: o.env, processor: o.processor })) };`);
  assert.equal(out.root, true);
  assert.deepEqual(out.ignorePatterns, ["dist/"]);
  assert.deepEqual(
    out.extends.map((e: any) => [e.kind, e.package, e.plugin, e.config]),
    [
      ["eslint", null, null, "recommended"],
      ["plugin", "eslint-plugin-react", "react", "recommended"],
      ["plugin", "@typescript-eslint/eslint-plugin", "@typescript-eslint", "recommended"],
      ["shareable", "eslint-config-standard", null, null],
      ["shareable", "eslint-config-airbnb", null, "hooks"],
      ["shareable", "@company/eslint-config", null, null],
      ["path", null, null, null],
    ],
  );
  assert.deepEqual(out.plugins.map((p: any) => [p.id, p.package]), [["react", "eslint-plugin-react"], ["@typescript-eslint", "@typescript-eslint/eslint-plugin"], ["import", "eslint-plugin-import"]]);
  assert.deepEqual(out.parser, { name: "@typescript-eslint/parser", kind: "package", package: "@typescript-eslint/parser" });
  assert.deepEqual(out.env, { node: true, es2022: true, browser: false });
  assert.deepEqual(out.globals, { a: "readonly", b: "writable", c: "writable", d: "off", e: "readonly" });
  assert.deepEqual(
    out.rules.map((r: any) => [r.rule, r.plugin, r.severity, r.options]),
    [
      ["semi", null, "error", []],
      ["quotes", null, "error", ["single", { avoidEscape: true }]],
      ["react/jsx-key", "react", "warn", []],
      ["@typescript-eslint/no-x", "@typescript-eslint", "off", []],
      ["bad", null, null, []],
    ],
  );
  assert.deepEqual(out.overrides, [{ files: ["*.test.js"], excludedFiles: ["fixture.js"], env: { mocha: true }, processor: "markdown/markdown" }]);
  assert.deepEqual(out.unknownKeys, ["weird"]);
  assert.deepEqual(out.problems, []);
});

test("module.exports and export default, comments and source order", async () => {
  assert.deepEqual(await read({ ".eslintrc.js": `// top\n'use strict';\nmodule.exports = { rules: { semi: 2 }, env: { node: true } }; /* tail */\n` }, ".eslintrc.js"), {
    format: "js", moduleSyntax: "commonjs", static: true, standalone: true, unreadable: null, values: { rules: { semi: 2 }, env: { node: true } }, comments: ["// top", "/* tail */"], keys: ["rules", "env"],
  });
  const esm = await read({ ".eslintrc.cjs": `export default {\n  parserOptions: { ecmaVersion:'latest', sourceType:'module' },\n};\n` }, ".eslintrc.cjs");
  assert.equal(esm.format, "cjs");
  assert.equal(esm.moduleSyntax, "esm");
  assert.deepEqual(esm.values, { parserOptions: { ecmaVersion: "latest", sourceType: "module" } });
});

test("configs that need running", async () => {
  const shared = await read({ ".eslintrc.js": `const shared = require('./shared');\nmodule.exports = { ...shared, rules: { semi: 'error' } };\n` }, ".eslintrc.js");
  assert.deepEqual([shared.static, shared.standalone, shared.keys], [false, false, null]);
  assert.match(shared.unreadable, /spreads/);
  const call = await read({ ".eslintrc.js": `module.exports = { parserOptions: { tsconfigRootDir: __dirname }, rules: { semi: 2 } };\n` }, ".eslintrc.js");
  assert.deepEqual([call.static, call.standalone, call.keys, call.unreadable], [false, true, ["parserOptions", "rules"], "not a literal: __dirname"]);
  const logic = await read({ ".eslintrc.js": `const rules = { semi: 2 };\nmodule.exports = { rules: { semi: 2 } };\n` }, ".eslintrc.js");
  assert.deepEqual([logic.static, logic.unreadable], [false, "the file runs code besides exporting the config"]);
  assert.equal((await read({ ".eslintrc.js": `module.exports = require("./base");\n` }, ".eslintrc.js")).unreadable, `the export isn't an object literal: require("./base")`);
});

test("YAML, JSON with comments, and the extensionless .eslintrc", async () => {
  const yml = `# project\nroot: true\nenv: { node: true, es2022: true }\nextends:\n  - eslint:recommended\nrules:\n  no-restricted-globals:\n    - error\n    - name: Buffer\n      message: Use \`import { Buffer } from "node:buffer"\`.\n  quotes: [2, 'single']\n  max-len: [warn, 0x50]\nsettings:\n  text: |\n    a\n    b\n`;
  assert.deepEqual(await read({ ".eslintrc.yml": yml }, ".eslintrc.yml"), {
    format: "yaml", moduleSyntax: null, static: true, standalone: true, unreadable: null, comments: ["# project"], keys: null,
    values: {
      root: true, env: { node: true, es2022: true }, extends: ["eslint:recommended"],
      rules: { "no-restricted-globals": ["error", { name: "Buffer", message: 'Use `import { Buffer } from "node:buffer"`.' }], quotes: [2, "single"], "max-len": ["warn", 80] },
      settings: { text: "a\nb\n" },
    },
  });
  assert.equal((await read({ ".eslintrc.yaml": `base: &b { semi: 2 }\nrules: *b\n` }, ".eslintrc.yaml")).unreadable, "YAML anchors, aliases or tags");
  const json = await read({ ".eslintrc.json": `{\n  // node\n  "env": {"node": true},\n  "rules": {"semi": "error"}\n}\n` }, ".eslintrc.json");
  assert.deepEqual([json.format, json.static, json.values, json.comments], ["json", true, { env: { node: true }, rules: { semi: "error" } }, ["// node"]]);
  assert.equal((await read({ ".eslintrc.json": `{"a": 1,}` }, ".eslintrc.json")).unreadable, "syntax errors");
  const bare = await read({ ".eslintrc": `{ "extends": ["eslint:recommended"], "ignorePatterns": ["dist/"] }\n` }, ".eslintrc");
  assert.deepEqual([bare.format, bare.values], ["eslintrc", { extends: ["eslint:recommended"], ignorePatterns: ["dist/"] }]);
  assert.deepEqual((await read({ ".eslintrc": `extends: standard\n` }, ".eslintrc")).values, { extends: "standard" });
});

test("package.json eslintConfig, the order in a directory, the cascade, .eslintignore", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0" }, eslintConfig: { root: true, rules: { semi: 2 } } }),
    ".eslintrc.json": `{"rules": {"quotes": 2}}`,
    ".eslintrc.js": `module.exports = { root: true };\n`,
    ".eslintignore": "# comment\n/cache\n\n*.min.js  \n",
    "src/.eslintrc.yml": "env: { browser: true }\n",
    "src/app/a.js": "",
    "node_modules/x/.eslintrc.json": "{}",
    "dist/.eslintrc": "{}",
  };
  const out = await query(target, `return {
    all: es.findConfigFiles(),
    root: es.configFilesIn("."),
    active: es.activeConfigIn("."),
    chain: es.configChain("src/app/a.js").map((c) => c.file),
    pkg: es.readConfig("package.json").values,
    ignore: es.ignoreFileIn("."),
    none: es.ignoreFileIn("src"),
  };`);
  assert.deepEqual(out, {
    all: [".eslintrc.js", ".eslintrc.json", "package.json", "src/.eslintrc.yml"],
    root: [".eslintrc.js", ".eslintrc.json", "package.json"],
    active: ".eslintrc.js",
    chain: ["src/.eslintrc.yml", ".eslintrc.js"],
    pkg: { root: true, rules: { semi: 2 } },
    ignore: { file: ".eslintignore", patterns: ["/cache", "*.min.js"] },
    none: null,
  });
});

test("the version check", async () => {
  const cfg = { ".eslintrc.json": "{}" };
  assert.match(await error({ "package.json": JSON.stringify({ devDependencies: { eslint: "^9.0.0" } }), ...cfg }, `return es.readConfig(".eslintrc.json");`), /declares eslint \^9\.0\.0, not ESLint 8/);
  assert.match(await error({ ...cfg }, `return es.readConfig(".eslintrc.json");`), /nothing at or above \.eslintrc\.json declares eslint/);
  assert.deepEqual(await query({ ...cfg }, `return [es.readConfig(".eslintrc.json").values, es.projectOf(".eslintrc.json")];`, { checkVersion: false }), [{}, null]);
  assert.deepEqual(await query({ "package.json": ESLINT8, ...cfg }, `return es.findProjects().map((p) => [p.dir, p.range]);`), [[".", "^8.57.0"]]);
});

test("inline config comments", async () => {
  const src = `/* eslint-env node, mocha */\n/* global a:writable, b */\n/* eslint semi: [2, "always"], quotes: 0 -- old style */\n// eslint-disable-next-line no-console\nconsole.log(1); // eslint-disable-line\n// eslint-env browser\n/* eslint-disable */\n`;
  const out = await query({ "package.json": ESLINT8, "src/a.js": src }, `return es.findInlineComments(root).map((c) => [c.node.range().start.line + 1, c.kind, c.names, c.description]);`, {}, "src/a.js");
  assert.deepEqual(out, [
    [1, "eslint-env", ["node", "mocha"], null],
    [2, "global", ["a", "b"], null],
    [3, "eslint", ["semi", "quotes"], "old style"],
    [4, "eslint-disable-next-line", ["no-console"], null],
    [5, "eslint-disable-line", [], null],
    [7, "eslint-disable", [], null],
  ]);
});

test("installed packages and their eslint peer", async () => {
  const out = await query(
    {
      "package.json": ESLINT8,
      "node_modules/eslint-plugin-new/package.json": JSON.stringify({ version: "7.0.0", peerDependencies: { eslint: "^8.57.0 || ^9.0.0" } }),
      "node_modules/eslint-plugin-old/package.json": JSON.stringify({ version: "2.0.0", peerDependencies: { eslint: "^7.0.0 || ^8.0.0" } }),
    },
    `return ["eslint-plugin-new", "eslint-plugin-old", "eslint-plugin-gone"].map((n) => es.installedPackage(n));`,
  );
  assert.deepEqual(out, [
    { package: "eslint-plugin-new", version: "7.0.0", eslintPeer: "^8.57.0 || ^9.0.0", acceptsEslint9: true },
    { package: "eslint-plugin-old", version: "2.0.0", eslintPeer: "^7.0.0 || ^8.0.0", acceptsEslint9: false },
    { package: "eslint-plugin-gone", version: null, eslintPeer: null, acceptsEslint9: null },
  ]);
});

test("removeConfig deletes the file or drops eslintConfig", async () => {
  const pkg = `{\n  "name": "x",\n  "eslintConfig": { "rules": { "semi": 2 } },\n  "devDependencies": { "eslint": "^8.57.0" }\n}\n`;
  const out = await edit({ "package.json": pkg, ".eslintrc.yml": "root: true\n" }, `return [...es.removeConfig(es.readConfig(".eslintrc.yml")), ...es.removeConfig(es.readConfig("package.json"))];`);
  assert.deepEqual(out, { ".eslintrc.yml": null, "package.json": `{\n  "name": "x",\n  "devDependencies": { "eslint": "^8.57.0" }\n}\n` });
});
