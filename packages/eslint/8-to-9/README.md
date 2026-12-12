# @codemod-models/eslint-8-to-9

Moves a project's root legacy ESLint config to `eslint.config.js`. It reads with
[`@codemod-models/eslint-8`](../8) and writes with [`@codemod-models/eslint-9`](../9), and rebuilds Dot's
standalone `eslintrc-to-flat-config` codemod (batch 5): its 8 transform fixtures and 3 workflow
fixtures (extensionless, JSON, YAML) are this package's specs, each run twice.

```bash
codemod workflow run -w packages/eslint/8-to-9/workflow.ts -t /path/to/project
```

The config moves through FlatCompat (`@eslint/eslintrc`), as Dot's does, so shareable configs, plugins,
`env` and overrides keep loading the way ESLint 8 loaded them:

```js
// before: .eslintrc.js
// Retain project rules.
module.exports = {
  root: true,
  extends: 'eslint:recommended',
  env: { node: true, es2022: true },
  rules: {'no-unused-vars': 'warn'}
};

// after: eslint.config.js
// Legacy comment: Retain project rules.
const { FlatCompat } = require("@eslint/eslintrc");
const js = require("@eslint/js");

const baseDirectory = __dirname;
const compat = new FlatCompat({
  baseDirectory,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

module.exports = [
  { ignores: ["**/.*","eslint.config.js"] },
  { languageOptions: { ecmaVersion: 5, sourceType: "script" } },
  ...compat.config({
    "extends": "eslint:recommended",
    "env": { ... },
    "rules": { ... }
  }),
];
```

| Area | Moved | Left for you |
| --- | --- | --- |
| Files | One root `.eslintrc.js`, `.cjs`, `.yaml`, `.yml`, `.json` or extensionless `.eslintrc` (YAML or JSON) becomes `eslint.config.js` (ESM when the root package.json says `"type": "module"`); comments are kept as `// Legacy comment:` lines | nested configs (and the root config when any exist), a second legacy config, an existing flat config, package.json `"eslintConfig"`, configs that need running (code besides the export, values that aren't literals, YAML anchors) |
| Config | `extends` (ESLint's, plugin and shareable configs), `plugins`, `env`, `globals`, `parserOptions`, `rules`, `settings`, `overrides` with `files` and `excludedFiles`, in source order; ESLint 8's default `ecmaVersion: 5` and `sourceType: "script"` are kept | `parser` and `processor` anywhere, path `extends`, `root: false`, keys FlatCompat would take differently (`noInlineConfig`...), overrides without `files` |
| Ignores | ESLint 8's default dotfile ignore, `ignorePatterns` and `.eslintignore` patterns as one global `ignores` element (`.eslintignore` stays, for you to delete) | escaped, whitespace-sensitive or `../` patterns |
| package.json | When nothing was left and every plugin and shareable config the config loads takes ESLint 9 (its installed `eslint` peer): `eslint` bumped to `^9.39.0`, `@eslint/eslintrc` and `@eslint/js` added | everything else; a plugin whose peer stops at 8 is reported by name |

A JavaScript or YAML config left for you gets a `TODO(eslintrc-to-flat): <why>.` line on top; JSON and
the extensionless `.eslintrc` stay byte for byte. Both are listed in the run's `leftForYou`. A package
that declares an ESLint major other than 8 or 9 is left alone and reported.

## Helpers

`src/index.ts` exports the steps for other workflows:

- **`migrateConfig(node)`**: `{ changes, left, migrated, to, packages }` for one legacy config file.
- **`blocker(values)`**: why a config's values can't move through FlatCompat, or null.
- **`toFlatIgnore(pattern)`**: an `ignorePatterns` or `.eslintignore` pattern as a flat `ignores` glob.
- **`packagesOf(config)`**, **`versionBlock(path)`**, **`flag(node, reason)`**, **`MARKER`**, **`FLAT_CONFIG`**.

## Tests

```bash
npm test
```

`tests/fixtures/<case>/{input,expected}/` are Dot's `tests`, run through `migrateConfig` on every
legacy config of the tree; `tests/workflow-fixtures/<case>/` are Dot's `workflow-tests`. `workflow.test.ts`
runs all 11 through `workflow.ts`, as Dot's `verification/check-workflow.sh` does. GAPS.md lists where
this package differs from Dot.
