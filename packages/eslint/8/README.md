# @codemod-models/eslint-8

ESLint 8's legacy config for jssg codemods, read without running it: `.eslintrc.js`, `.eslintrc.cjs`,
`.eslintrc.yaml`, `.eslintrc.yml`, `.eslintrc.json`, the extensionless `.eslintrc` (YAML or JSON) and
package.json `"eslintConfig"`, with `.eslintignore`. Each config is read into its values (in source
order) and a typed config: `env`, `globals`, `extends` (ESLint's own, plugin and shareable configs,
paths) with the packages they name, `plugins`, `parser` and `parserOptions`, `processor`, `rules`
(severity and options), `overrides` (`files`, `excludedFiles`, nested overrides), `settings`,
`ignorePatterns` and `root`. The model also says which configs need running (code besides the export,
values that aren't literals, YAML anchors), the cascade a file gets, inline config comments, and what an
installed plugin's `eslint` peer accepts.

A config's package is the nearest package.json at or above it that declares `eslint`. Helpers that read
a config check that it declares 8 (lockfile first, else the range's lowest version) and throw
otherwise, naming the file and the range.

```ts
import { forEachFile, step } from "codemod/workflow";
import { eslint } from "@codemod-models/eslint-8";

// Rules each legacy config turns off.
export default async function main() {
  return step("off rules", () => {
    const es = eslint();
    return es.findConfigFiles().map((file) => {
      const c = es.readConfig(file);
      return { file, static: c.static, off: c.config?.rules.filter((r) => r.severity === "off").map((r) => r.rule) ?? null };
    });
  });
}
```

## API

`eslint({ checkVersion? })` returns the helpers below. Call it inside a step. JavaScript configs are read
as TSX, `.json` as JSON, YAML and the extensionless `.eslintrc` as YAML (js-yaml's core schema).

### Records

- **`LegacyConfig`**: `{ file, dir, format, moduleSyntax, static, unreadable, standalone, values, config, objectNode, options, comments, hasErrors }`. `format` is `js`, `cjs`, `yaml`, `json`, `eslintrc` or `package.json`. `static` says the whole config reads without running anything; `unreadable` says why not (`the file runs code besides exporting the config`, `not a literal: __dirname`, `YAML anchors, aliases or tags`...). `options` holds a JavaScript config's keys with their nodes (and literal values) even when it isn't static.
- **`TopConfig`** (`config`): `{ root, ignorePatterns, env, globals, extends, plugins, parser, parserOptions, processor, rules, settings, overrides, noInlineConfig, reportUnusedDisableDirectives, unknownKeys, problems }`. `globals` are normalized to `readonly`, `writable` or `off`; `problems` lists values of the wrong shape.
- **`ExtendsRef`**: `{ name, kind, package, plugin, config }`: `plugin:@typescript-eslint/recommended` is `{ kind: "plugin", package: "@typescript-eslint/eslint-plugin", plugin: "@typescript-eslint", config: "recommended" }`; `airbnb/hooks` is `{ kind: "shareable", package: "eslint-config-airbnb", config: "hooks" }`.
- **`PluginRef`** `{ name, id, package }`, **`ParserRef`** `{ name, kind: "espree" | "package" | "path", package }`.
- **`RuleSetting`**: `{ rule, plugin, severity, options, value }`; `severity` is `off`, `warn`, `error` or null when invalid.
- **`Override`**: a `ConfigBody` with `files` and `excludedFiles`.
- **`InlineComment`**: `{ node, kind, value, names, description }` for `eslint`, `eslint-env`, `global`, `exported`, `eslint-disable`, `eslint-enable`, `eslint-disable-line` and `eslint-disable-next-line`.
- **`InstalledPackage`**: `{ package, version, eslintPeer, acceptsEslint9 }`, from node_modules.
- **`Project`**: `{ dir, manifest, version, range }`.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on ESLint 8; the package of a path |
| `findConfigFiles()` | every legacy config outside node_modules, dist, build, coverage, vendor |
| `configFilesIn(dir)`, `activeConfigIn(dir)` | a directory's configs in ESLint's order; the one ESLint uses |
| `readConfig(file)`, `configOf(node)`, `readValues(values)`, `exportedConfig(root)` | a config, read |
| `configChain(path)` | the configs ESLint merges for a file, nearest first, up to `root: true` |
| `ignoreFileIn(dir)` | `.eslintignore` patterns |
| `findInlineComments(node)` | inline config comments |
| `installedPackage(name, from?)` | a plugin's, parser's or shareable config's installed version and `eslint` peer |

Module exports: `readExtends`, `readPlugin`, `readParser`, `readRule`, `normalizePackageName`,
`shorthandName`, `rulePlugin`, `isPath`, `CONFIG_NAMES`, `LEGACY_FILES`, `TOP_KEYS`, `OVERRIDE_KEYS`,
`SKIP_DIRS`.

### Edits

```ts
es.removeConfig(es.readConfig(".eslintrc.yml"));
// deletes .eslintrc.yml

es.removeConfig(es.readConfig("package.json"));
// { "name": "x", "eslintConfig": { ... }, "devDependencies": {...} }  ->  { "name": "x", "devDependencies": {...} }
```

## Tests

```bash
npm test
```
