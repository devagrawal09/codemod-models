# @codemod-models/postgres-4

Postgres.js 4: the `sql` tag binds its values; `unsafe` and `file` take text and paths as they are.

`postgres().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `sql.unsafe(text)` (SQL), `sql.file(path)` (a path), on the client and inside `sql.begin` transactions.
- **Sensitive actions**: a tagged query and `unsafe` are `db-raw`.
- **Callbacks**: the function passed to `sql.begin` receives a client.
- `sql(name)` and `sql.identifier(...parts)` quote identifiers and are not sinks.
- Verified against postgres 4.2.0 (`types/index.d.ts`, README); see `docs/security-models/verification/sql-nosql.json`.

It knows only `postgres`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
