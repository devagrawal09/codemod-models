# @codemod-models/kysely-0.29

Kysely: the query builder and the `sql` tag bind values; `sql.raw`, `sql.lit` and dynamic references take text as it is.

`kysely().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `sql.raw`, `sql.lit`, `sql.id`, `sql.ref`, `sql.table`, `db.dynamic.ref`, `db.dynamic.table`.
- **Sanitizers**: the `sql` tag (its values are bound).
- **Sensitive actions**: `insertInto`, `updateTable`, `replaceInto`, `mergeInto` write; `deleteFrom` deletes; `selectFrom` reads.
- **Callbacks**: the function passed to `transaction().execute` receives a `Kysely`.

It knows only `kysely`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.29.9; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
