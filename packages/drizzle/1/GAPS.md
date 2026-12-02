# jssg gaps the model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid models' GAPS.md has the gaps
all models share (no custom crawlable lookup, no reference kind, no helper for
a file's declared major).

## Lookups

- **Relational queries are found by shape.** `findQueries` takes any
  `<x>.query.<table>.findMany(...)` or `findFirst(...)` in a Drizzle file, and
  doesn't prove that `<x>` is a `drizzle()` client: the client usually lives in
  another file, reached through an import or a function's return. A
  `valueOf(node)` that followed a binding to the call that made it (across
  files) would let the model check the receiver.
- **The schema key is taken to be the table's const name.** `r.users` and
  `db.query.users` use the key the table has in the schema object, which is the
  export name. A table re-exported under another name is reported under its
  const name. jssg's `resolveExport` gives the definition, not the chain of
  names it went through.
- **`oppositeOf` looks only inside the relation's own definition.** That is
  what Drizzle does too: `defineRelationsPart` calls are processed on their
  own, so a relation's columns can't come from another part. The model follows
  Drizzle here rather than working around jssg.

## Edits

- **`insertAfter` writes a list separator only when one already follows.**
  After the last item of a one-line object it inserts the text with no comma,
  and the strict syntax check rejects it. `addColumn` replaces the last column
  with itself plus `, key: builder` instead. A list-aware insert (`insertItem`)
  would settle it for every model.
- **A `code()` template reads `$NAME` in the user's text as a hole.** Edits that
  carry user code pass plain strings, which ast-edit writes as they are.

## Where callback rules would help

- `defineRelations(schema, fn)` and `defineRelationsPart(schema, fn)`: `fn` is
  called with `r`, whose `r.one.<table>` and `r.many.<table>` build relations
  and whose `r.<table>.<column>` are the schema's columns.
- `pgTable(name, columns, fn)`: `fn` is called with the table's columns.
- `db.query.<table>.findMany({ where: { RAW: fn }, orderBy: fn, extras: { x: fn } })`:
  each `fn` is called with the table's columns and Drizzle's operators.

Today the model reads these shapes syntactically and doesn't depend on rules.
