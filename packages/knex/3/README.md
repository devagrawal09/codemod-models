# @codemod-models/knex-3

Knex 3: builder calls bind their values; `raw` and the `*Raw` builders take SQL text, with bindings as the safe form.

`knex().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `raw` on a knex instance and on its `schema`; `whereRaw`, `orWhereRaw`, `andWhereRaw`, `havingRaw`, `orHavingRaw`, `orderByRaw`, `groupByRaw`, `joinRaw`, `fromRaw` (the text), `withRaw` (the text, the second argument) on a query builder: `knex(table)`, the knex instance itself, `knex.queryBuilder()` and `knex.from(table)`.
- A builder made by calling the instance (`knex(table).whereRaw(...)`) is the path `default()().whereRaw`; the security-facts resolver does not follow a member of a call's call yet, so those facts are reached only through `types` (`QueryBuilder`) until it does.
- **Sensitive actions**: `raw` is `db-raw`; `insert`, `update`, `upsert` write; `del`, `delete`, `truncate` delete; `select`, `first`, `pluck` read.
- **Callbacks**: the function passed to `transaction` receives a knex instance.
- Verified against knex 3.3.0 (`types/index.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `knex`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.3.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
