# jssg gaps the Solid 1 to 2 migration ran into

Things the migration works around, or can't do, with today's public jssg APIs.
Each says what it does instead. Gaps in reading Solid code are in each model's
own GAPS.md.

## Edits

- **Merging imports from two modules.** 2.0 folds `solid-js/store` into
  `solid-js`. `ensureImport` adds a name, but there's no way to say "move this
  import declaration's names into that one", so a file importing from both
  ends up with two `solid-js` imports. Valid, but untidy.
- **No edit that inserts at a position.** Wrapping a node (`[first, value]`
  around a `classList` value, `tooltip(() => value)` around a directive's value,
  ` keyed={false}` after `each`) as a replace with the node's text overlaps any
  other helper's edit inside it. The migration makes a zero-width edit by
  taking one from `node.replace()` (which carries the file) and moving its
  `startPos`/`endPos`. An `insertAt(node, "start" | "end", text)` in
  `codemod/ast-edit` would say this directly.
- **Edits that rebuild a call from its text can't compose with edits inside
  it.** `migrateEffect` and `migrateBatch` copy their callbacks' text, so a
  store setter migrated inside them in the same commit overlaps. The workflow
  runs them in later steps than the helpers that edit inside them. A template
  hole that carries inner edits into the copy, usable from helpers that build
  text, would let one step do it.
- **Removed exports stay imported until a later step.** Whether an import is
  still used is only known once every helper's edits land, so dropping
  `batch`, `Index`, `on`... is its own last step (`removeDroppedImports`).
