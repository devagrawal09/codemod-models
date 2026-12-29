# ESLint 9 flat config

`eslintLists(root)` identifies literal ignore patterns and their ownership.
It recognizes default ESM and `module.exports` configs, private const bindings,
literal spreads, and `eslint/config` helpers. It does not run config code.
A scoped ignore isn't a global directory exclusion. Treat `review`, `computed`,
`basePath` and an opaque sibling as reasons not to edit. A caller may supply
known preset module specifiers; with no such evidence imports are opaque.

`finalRuleHint(root, rule)` returns `{ value, appliesTo }` from the last
literal object in `export default [...]` (or an array in a private, unshared
`const`). Earlier opaque presets are fine, but it never falls back to them.
Use `value` only when `appliesTo(path)` accepts the config-relative path
with `/` separators. It recognizes
the `files` globs `**/*.{js,jsx,ts,tsx}`, `**/*.tsx`, and `**/*.ts`, and
literal scoped ignores such as `src/lib/skip.ts`, `**/package.json`, and
`**/dist/**`. Unsupported selectors, `basePath`, and an ambiguous last layer
give no hint. This is style evidence only, not lint resolution or permission
to edit ignore lists.

This is the subset of the 9.x flat format also exercised under ESLint 10.
No legacy eslintrc, external module evaluation, arbitrary factory resolution,
or claim about whether a particular CLI invocation uses this config. See the
migration's `tests/ignore-files.test.ts` for real path and rule checks.
