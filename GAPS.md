# jssg gaps hit by the nuqs 1 → 2 migration

Each line covers what the migration needed, the workaround, and what jssg would need.

## Editing

- **Removing one import specifier.** `remove(specifier)` leaves the comma. Workaround: widen the Edit's `endPos` to the next specifier (the React model's span hack). Needed: list-aware `remove()` for specifiers and arguments.
- **Pruning an import that edits left unused.** After `queryTypes.*` members are replaced, the `queryTypes` specifier stays in the `nuqs` import. Workaround: none; documented as a limit. Needed: a `pruneImports(root, edits)`-style helper in `codemod/ast-edit` that drops specifiers with no remaining references after a set of edits.

## Reading

- **`codemod/deps` is workflow-only.** The helpers import `@codemod-models/nuqs-1`, which imports `codemod/deps`, so they load only in a workflow step, not a plain `jssg run` transform, even though they never check versions. Needed: `codemod/deps` loadable in transforms (throwing only when called), or lazy module loading.
