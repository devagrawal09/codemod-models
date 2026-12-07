# @codemod-models/better-sqlite3-13

better-sqlite3: `prepare`, `exec` and `pragma` take SQL text; values are bound when a statement runs.

`betterSqlite3().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `prepare`, `exec`, `pragma`, `explain` (SQL text); the database file path given to the constructor, `backup` and `loadExtension` (a path).
- **Sensitive actions**: `prepare` and `exec` are `db-raw`; `backup` writes a file.
- Verified against better-sqlite3 13.2.0 (`lib/database.js`, `lib/methods`) and @types/better-sqlite3 9.6.0; see `docs/security-models/verification/sql-nosql.json`.

It knows only `better-sqlite3`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 13.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
