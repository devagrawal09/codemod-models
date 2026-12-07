# @codemod-models/better-sqlite3-12

better-sqlite3 12: `prepare`, `exec` and `pragma` take SQL text; values are bound when a statement runs.

`betterSqlite3().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `prepare`, `exec`, `pragma` (SQL text); the database file path given to the constructor, `backup` and `loadExtension` (a path).
- **Sensitive actions**: `prepare` and `exec` are `db-raw`; `backup` writes a file.
- Same facts as better-sqlite3 13 except `explain`, which 12 does not have (`lib/database.js` has no `Database.prototype.explain`).
- Verified against better-sqlite3 12.11.1 (`lib/index.js`, `lib/database.js`, `lib/methods`, README). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `better-sqlite3`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 12.11.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
