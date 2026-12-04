# @codemod-models/elastic-elasticsearch-8

The Elasticsearch client 8: the calls that index, update and delete documents and indices, and the query-language calls that take text.

`elasticElasticsearch().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `index`, `create`, `update`, `bulk`, `updateByQuery`, `reindex` are `db-write`; `delete`, `deleteByQuery`, `indices.delete` are `db-delete`; `search`, `get`, `mget`, `msearch`, `count` are `db-read`; `sql.query` and `esql.query` are `db-raw`.
- **Sinks**: the `query` (or `body.query`) of `sql.query` (`sql`) and of `esql.query` (`nosql`); `params` are the safe form.
- Same facts as the 9 client, plus the deprecated `body` key that 8 still accepts (`lib/api/typesWithBodyKey.d.ts`): the query text can sit at `body.query`.
- Verified against @elastic/elasticsearch 8.19.2 (`index.d.ts`, `lib/api/index.d.ts`, `lib/api/api/sql.d.ts`, `lib/api/api/esql.d.ts`, `lib/api/api/indices.d.ts`, `lib/api/types.d.ts`, `lib/api/typesWithBodyKey.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `@elastic/elasticsearch`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.19.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
