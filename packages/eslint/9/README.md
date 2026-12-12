# @codemod-models/eslint-9

ESLint 9's flat config for jssg codemods: `eslint.config.{js,mjs,cjs,ts,mts,cts}`, read into the
exported array (a literal, `defineConfig(...)` from `eslint/config`, or typescript-eslint's
`tseslint.config(...)`, followed through a top-level `const`), its elements (config objects, spreads,
references such as `js.configs.recommended`, `globalIgnores([...])` calls; nested arrays flattened),
each config object's `files`, `ignores`, `rules` (severity and options), `plugins`, `languageOptions`,
`linterOptions` and `settings`, global ignores, the file's imports and requires, and its FlatCompat
instances with the calls made on them. Edits add elements, set rules and keys, add global ignores, add
imports (or requires), and write new config files, FlatCompat set-up included.

A config's package is the nearest package.json at or above it that declares `eslint`. Helpers check
it declares 9 and throw otherwise; a migration that writes flat config while the package still declares
8 passes `{ checkVersion: false }`.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { eslint } from "@codemod-models/eslint-9";

// Ignore the build output everywhere.
export default async function main() {
  await step("ignore dist", forEachFile({ include: ["**/eslint.config.{js,mjs,cjs}"] }, (file) => {
    const es = eslint();
    const root = parse(file).root();
    commitChanges(es.addIgnores(es.readConfig(root), ["dist/"]));
  }));
}
```

## API

`eslint({ checkVersion? })` returns the helpers below. Call it inside a step. `.ts`, `.mts` and `.cts`
configs are read as TypeScript, the others as TSX.

### Records

- **`FlatConfigFile`**: `{ file, dir, format, moduleSyntax, exportNode, wrapper, listNode, elements, imports, compat, unreadable, hasErrors }`. `wrapper` is `array`, `defineConfig`, `tseslint.config` or null (`unreadable` says why); `listNode` is where elements go.
- **`FlatElement`**: `{ node, index, kind, object, target, compat, globalIgnores }`. `kind` is `object`, `spread`, `reference`, `call` or `other`; `compat` is the FlatCompat call it is or spreads.
- **`ConfigObject`**: `{ node, entries, opaque, name, files, ignores, globalIgnores, rules, rulesOpaque, plugins, languageOptions, linterOptions, settings, unknownKeys }`. `globalIgnores` marks an object with only `ignores` (and `name`).
- **`FlatRule`**: `{ rule, plugin, severity, options, value, pair, valueNode }`.
- **`FlatCompatUse`**: `{ local, node, options, calls }`, each call `{ node, method, args, values }`.
- **`Binding`**: `{ local, source, imported, kind, statement }` for imports and top-level requires.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on ESLint 9; the package of a path |
| `configFilesIn(dir)`, `configFor(path)` | a directory's flat configs in ESLint's order; the one a file gets |
| `readConfig(root or path)` | the config, read |
| `findBindings(root)` | imports and requires |

### Edits

```ts
es.appendElement(config, '{ files: ["*.md"] }');
// module.exports = [a, b];  ->  module.exports = [a, b, { files: ["*.md"] }];

es.setRule(config.elements[0].object, "quotes", '["error", "single"]');
// { rules: { semi: 2 } }  ->  { rules: { semi: 2, quotes: ["error", "single"] } }
// { languageOptions: {} } ->  { languageOptions: {}, rules: { quotes: ["error", "single"] } }

es.addIgnores(config, ["dist/"]);
// [globalIgnores(["a/"]), ...]  ->  [globalIgnores(["a/", "dist/"]), ...]
// [{ files: [...] }]            ->  [{ ignores: ["dist/"] }, { files: [...] }]

es.ensureImport(config, root, { from: "globals", default: "globals" });
// ESM: import globals from "globals";   CommonJS: const globals = require("globals");

es.createConfig(".", { moduleSyntax: "commonjs", ...flatCompatSetup("commonjs"), elements: [ignoresText(["**/.*"]), compatCallText("config", { env: { node: true } })] });
// eslint.config.js: FlatCompat from @eslint/eslintrc, js from @eslint/js, then
// module.exports = [{ ignores: ["**/.*"] }, ...compat.config({ "env": { "node": true } })];
```

`setKey(object, key, valueText)` sets any other key. Module exports `configFileText(spec)`,
`flatCompatSetup(moduleSyntax, baseDirectory?)`, `ignoresText`, `compatCallText`, `importText`,
`ruleValueText`, `readSeverity` and `rulePlugin` build source without a file.

## Tests

```bash
npm test
```
