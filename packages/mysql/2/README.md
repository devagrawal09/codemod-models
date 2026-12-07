# @codemod-models/mysql-2

mysql 2: which calls run SQL text, which values are escaped, and which helpers escape.

`mysql().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` on a connection, a pool, a pooled connection and a pool-cluster namespace: the SQL text, or `sql` of an options object. `createQuery(sql)`. `raw(text)` (its text skips escaping).
- **Sanitizers**: `escape`, `escapeId` (module-level and on a connection or pool).
- **Propagators**: `format(sql, values)` keeps `sql` as it is.
- **Sensitive actions**: every `query` is `db-raw`.
- Verified against mysql 2.18.1 (`Readme.md`, `@types/mysql` 2.15.28); see `docs/security-models/verification/sql-nosql.json`.

It knows only `mysql`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.18.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
