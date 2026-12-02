# What the migration leaves, and the jssg gaps behind it

The workflow returns `leftForYou`: one message per file it couldn't rewrite,
naming the file, line and why. That file is left as it was for that step.

## Left for you

- **A relation with no `fields` and no relation back.** 0.x accepted it until a
  query used it; 1.x needs `from` and `to`, and nothing says which columns they
  are.
- **A table with row-level security under a client casing.** `pgTable.withRLS`
  has no `snakeCase` form, so its columns need database names by hand.
- **Clients with different casings.** 1.x sets casing per table, and the
  migration can't tell which client reads which table. It stops before writing
  anything.
- **An extras callback that doesn't return an object literal**, since its
  extras can't be split by name.

## Rewritten, with a catch

- **`and()` with one part that has no object form** keeps the whole condition
  under `RAW`, not just that part. `RAW` takes the same operators, so it still
  runs; only the part could move.
- **An `orderBy` that names a column of another table** becomes
  `() => [...]`, still reading the outer table's columns. Inside a nested
  `with` that is the outer query's table, which may not be what 1.x orders
  the nested rows by. Check those by hand.
- **Imports the old code used are left in place** (`and`, `eq`, `pgTable` after
  the casing move). TypeScript and linters report them; jssg has no "remove
  this import if nothing uses it" helper, and `references` can't say that a
  binding is unused across a file's later edits.

## jssg gaps

- **Steps can't share one file's edits.** Queries, relations, clients and
  casing each run as their own step, in that order, so their imports
  (`ensureImport` of `defineRelations`, `snakeCase`) never overlap in one
  commit. One `commitChanges` with all of them would throw on the overlapping
  import edits.
- **The relation targets of a nested `with` come from every file.** A first
  step reads every file's relations into a map (`table → relation → target`)
  so the query step knows which table `with: { posts: { where } }` reads. A
  crawlable lookup from a `with` key to its relation would replace the map.
- **The schema key is taken to be the table's const name**, as in both models.
- **`insertAfter` drops the comma after a single-item list**, so the casing
  move replaces a creator's argument instead of inserting after it.
