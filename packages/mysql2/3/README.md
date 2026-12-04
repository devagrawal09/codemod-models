# @codemod-models/mysql2-3

mysql2 3: which calls run SQL text, which arguments are escaped or bound, and which helpers escape.

`mysql2().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` and `execute` on a connection, a pool, a pooled connection, a pool-cluster namespace (`of()`) and their `.promise()` wrappers: the SQL text, or `sql` of an options object. `prepare(sql)` on a connection. `raw(text)`, whose text skips escaping.
- **Sanitizers**: `escape`, `escapeId` (module-level and on a connection or pool).
- **Propagators**: `format(sql, values)` keeps `sql` as it is.
- **Sensitive actions**: every `query` and `execute` is `db-raw`.
- Verified against mysql2 3.26.1 (`typings/mysql`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `mysql2`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.26.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
