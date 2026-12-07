# @codemod-models/tedious-20

tedious: a `Request` takes SQL text; values added with `addParameter` are bound.

`tedious().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the SQL text of `new Request(text, callback)`.
- **Sensitive actions**: `execSql`, `execSqlBatch`, `callProcedure`, `execBulkLoad` on a connection are `db-raw`.

It knows only `tedious`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 20.4.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
