# @codemod-models/better-sqlite3-13

better-sqlite3: `prepare`, `exec` and `pragma` take SQL text; values are bound when a statement runs.

`betterSqlite3().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `prepare`, `exec`, `pragma` (SQL text); the database file path given to the constructor (a path).
- **Sensitive actions**: `prepare` and `exec` are `db-raw`; `backup` writes a file.

It knows only `better-sqlite3`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 13.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
