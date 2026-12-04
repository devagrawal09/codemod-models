# @codemod-models/elastic-elasticsearch-9

The Elasticsearch client: the calls that index, update and delete documents and indices, and the query-language calls that take text.

`elasticElasticsearch().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `index`, `create`, `update`, `bulk`, `updateByQuery`, `reindex` are `db-write`; `delete`, `deleteByQuery`, `indices.delete` are `db-delete`; `search`, `get`, `mget`, `msearch`, `count` are `db-read`; `sql.query` and `esql.query` are `db-raw`.
- **Sinks**: the `query` of `sql.query` (`sql`) and of `esql.query` (`nosql`); `params` are the safe form.
- Verified against @elastic/elasticsearch 9.5.1 (`lib/api/index.d.ts`, `lib/api/api/*.d.ts`, `lib/api/types.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `@elastic/elasticsearch`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.5.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
