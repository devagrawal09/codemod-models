# Gaps in the ESLint 9 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../react-router/5/GAPS.md](../../react-router/5/GAPS.md) (raw position edits refused, TypeScript
parameter properties) apply here too.

- **`insertAfter` on an object's last pair** doesn't add it as a list item: it makes a syntax error ("unexpected `:`"). Array elements work. Workaround: `setRule` and `setKey` replace the last pair with itself plus `, key: value`. jssg: object members as list items, like array elements and arguments.
- **Edits on the same pair overlap.** Replacing the last rule's value and adding a rule after it in one commit nest one edit in the other, and `commitChanges` reports a syntax error instead of an overlap. Workaround: one `setRule` per object per commit. jssg: name overlapping edits as such.

## Not read (never guessed)

- **Configs built by code**: a function's return, `[...base, ...]` from another file, `tseslint.config` without the import, `export default await x`. `unreadable` says why, and spreads and references stay opaque (`kind: "spread"`, `"reference"`): the model doesn't open `js.configs.recommended` or a plugin's configs.
- **What `files` and `ignores` match**: patterns are kept as written; no glob matching against the tree.
- **`languageOptions`, `linterOptions`, `settings` values**: nodes only.
- **`--config` and `ESLINT_USE_FLAT_CONFIG`**: `configFor` is the lookup from a file's directory up, as `eslint` does without flags.
