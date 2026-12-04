# @codemod-models/postgres-3

Postgres.js 3: the `sql` tag binds its values; `unsafe` and `file` take text and paths as they are.

`postgres().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `sql.unsafe(text)` (SQL), `sql.file(path)` (a path), on the client and inside `sql.begin` transactions.
- **Sensitive actions**: a tagged query and `unsafe` are `db-raw`.
- **Callbacks**: the function passed to `sql.begin` or `sql.savepoint` receives a client.
- `sql(name)` quotes identifiers and is not a sink. The transaction mode string of `sql.begin(mode, fn)` is reduced to letters and spaces before it is sent.
- Same facts as Postgres.js 4 (3 has no `sql.identifier` or `sql.batch`). The default export is `postgres` in ESM (`src/index.js`) and `module.exports = Postgres` in CommonJS (`cjs/src/index.js`).
- Verified against postgres 3.4.10 (`types/index.d.ts:680-730`, `src/index.js:47,234-288`, README). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `postgres`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.4.10; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
