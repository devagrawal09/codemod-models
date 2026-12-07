# @codemod-models/neo4j-driver-6

The Neo4j driver: `executeQuery` and `run` take Cypher text; parameters are bound.

`neo4jDriver().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the text (or `text` of a query object) of `executeQuery` on a driver, `run` on a session, an rx session and a transaction from `beginTransaction()`.
- **Sensitive actions**: each is `db-raw`.
- **Callbacks**: the function passed to `executeRead` and `executeWrite` receives a transaction with `run`.
- The `Session` and `Driver` types live in `neo4j-driver-core`, which is not in the vendored set; the facts are checked against the core code bundled in `lib/browser/neo4j-web.esm.js` (6.3.2), `types/query-runner.d.ts` and the README; see `docs/security-models/verification/sql-nosql.json`.

It knows only `neo4j-driver`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.3.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
