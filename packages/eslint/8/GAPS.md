# Gaps in the ESLint 8 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../react-router/5/GAPS.md](../../react-router/5/GAPS.md) (raw position edits refused, TypeScript
parameter properties) apply here too.

- **YAML is a syntax tree, not data.** The model reads tree-sitter's YAML grammar into values itself (core schema: maps, lists, plain, quoted and block scalars, booleans, nulls, numbers); anchors, aliases and tags are `unreadable`. jssg: a YAML value reader in `codemod/files` (the Mocha model hand-reads flat maps for the same reason).
- **JSON with comments.** `.eslintrc.json` may hold comments (ESLint strips them); `JSON.parse` refuses them, so the model reads the JSON grammar's tree. Trailing commas are syntax errors there, as in ESLint.
- **package.json `"eslintConfig"`** is read with `JSON.parse`; `options` and nodes exist only for JavaScript configs.
- **A comment's `*/` in a TSDoc comment** ends it: writing `/* eslint */` in a doc comment made the module fail to load with only "Transpilation failed: Syntax error", no line. jssg: the line in transpile errors.

## Not read (never guessed)

- **Configs that need running**: `require()`, `__dirname`, spreads of a shared object, a computed export. `static` is false and `unreadable` says why; `options` still lists the literal keys of a JavaScript config.
- **What `extends` and `plugins` load**: the model names the packages; it doesn't open shareable configs or plugins (only their package.json, for `installedPackage`).
- **`--config`, `--no-eslintrc`, `--ignore-path`, `--rulesdir` and the personal `~/.eslintrc`**: CLI flags and files outside the target aren't read.
- **Inline `/* eslint rule: ... */` values**: the rule ids are listed; the values stay text.
