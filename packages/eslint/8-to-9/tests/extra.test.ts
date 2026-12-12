// Cases beyond Dot's fixtures: the package.json step, the version check, what the models read that Dot flagged.
import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate, runMigration } from "./helpers.ts";
import { toFlatIgnore } from "../src/index.ts";

const RC = `module.exports = { root: true, extends: ["eslint:recommended", "plugin:react/recommended"], plugins: ["react"] };\n`;

test("package.json moves to ESLint 9 when nothing was left", async () => {
  const target = {
    "package.json": JSON.stringify({ scripts: { lint: "eslint ." }, devDependencies: { eslint: "^8.57.0", "eslint-plugin-react": "^7.37.0" } }, null, 2) + "\n",
    "node_modules/eslint-plugin-react/package.json": JSON.stringify({ version: "7.37.5", peerDependencies: { eslint: "^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9.7" } }),
    ".eslintrc.js": RC,
  };
  const { tree, output } = await runMigration(target);
  assert.equal(tree[".eslintrc.js"], undefined);
  assert.match(tree["eslint.config.js"], /\.\.\.compat\.config\(\{\n {4}"extends": \[/);
  assert.deepEqual(JSON.parse(tree["package.json"]).devDependencies, { eslint: "^9.39.0", "eslint-plugin-react": "^7.37.0", "@eslint/eslintrc": "^3.3.1", "@eslint/js": "^9.39.0" });
  assert.deepEqual(output.packages, ["package.json"]);
  assert.deepEqual(output.leftForYou, []);
  const again = await runMigration(tree);
  assert.deepEqual(again.tree, tree, "a second run changes nothing");
});

test("a plugin whose eslint peer stops at 8 keeps ESLint 8, and says so", async () => {
  const target = {
    "package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0", "eslint-plugin-react": "^7.0.0" } }),
    "node_modules/eslint-plugin-react/package.json": JSON.stringify({ version: "7.20.0", peerDependencies: { eslint: "^3 || ^4 || ^5 || ^6 || ^7" } }),
    ".eslintrc.js": RC,
  };
  const { tree, output } = await runMigration(target);
  assert.ok(tree["eslint.config.js"]);
  assert.equal(tree["package.json"], target["package.json"]);
  assert.deepEqual(output.leftForYou, [{ file: "package.json", reason: "ESLint stays on ^8.57.0: eslint-plugin-react@7.20.0 takes eslint ^3 || ^4 || ^5 || ^6 || ^7; upgrade them, then eslint to 9." }]);
});

test("a config left for you keeps package.json as it was", async () => {
  const target = { "package.json": JSON.stringify({ devDependencies: { eslint: "^8.57.0" } }), ".eslintrc.js": RC, "test/.eslintrc.yml": "env: { mocha: true }\n" };
  const { tree, output } = await runMigration(target);
  assert.equal(tree["package.json"], target["package.json"]);
  assert.equal(tree["test/.eslintrc.yml"], "# TODO(eslintrc-to-flat): nested legacy config needs a manual files-scoped flat config.\nenv: { mocha: true }\n");
  assert.deepEqual(output.leftForYou.map((l: any) => l.file), [".eslintrc.js", "test/.eslintrc.yml"]);
});

test("a package on ESLint 7 is left alone and reported", async () => {
  const target = { "package.json": JSON.stringify({ devDependencies: { eslint: "^7.32.0" } }), ".eslintrc.json": `{"rules": {"semi": 2}}` };
  const { tree, output } = await runMigration(target);
  assert.deepEqual(tree, target);
  assert.deepEqual(output.leftForYou, [{ file: ".eslintrc.json", reason: "package.json declares eslint ^7.32.0, not ESLint 8" }]);
});

test("YAML Dot flags that the model reads: folded scalars and empty values", async () => {
  const yml = `rules:\n  no-restricted-syntax:\n    - error\n    - selector: CallExpression\n      message: >\n        Use the helper\n        instead.\nsettings:\n`;
  const { tree } = await migrate({ ".eslintrc.yml": yml });
  assert.match(tree["eslint.config.js"], /"message": "Use the helper instead\.\\n"/);
  assert.match(tree["eslint.config.js"], /"settings": null/);
  const anchors = await migrate({ ".eslintrc.yaml": `base: &b 2\nrules: { semi: *b }\n` });
  assert.equal(anchors.tree[".eslintrc.yaml"], `# TODO(eslintrc-to-flat): config syntax needs manual review: YAML anchors, aliases or tags.\nbase: &b 2\nrules: { semi: *b }\n`);
});

test("ignore patterns", () => {
  assert.deepEqual(["tmp.js", "/out", "vendor/", "!vendor/keep.js", "src/cache/", "./a", "**/x"].map(toFlatIgnore), ["**/tmp.js", "out", "**/vendor/", "!vendor/keep.js", "src/cache/", "a", "**/x"]);
  assert.throws(() => toFlatIgnore("../up"), /unsupported ignore pattern/);
  assert.throws(() => toFlatIgnore("a\\ b"), /escaped/);
});
