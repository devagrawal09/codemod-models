# @codemod-models/typeorm-0.3

TypeORM 0.3: `query(text, parameters)` and query-builder conditions take SQL text; repositories and the entity manager write and delete; the deprecated globals (`getRepository`, `getManager`, `getConnection`) reach the default connection.

`typeorm().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` on a `DataSource` or `Connection` (also from `getConnection()` and `createConnection()`), an `EntityManager` (also `getManager()`), a `QueryRunner` and a `Repository` (also `getRepository(Entity)`, `getTreeRepository(Entity)`) (the text); the text of `where`, `andWhere`, `orWhere`, `having`, `andHaving`, `orHaving`, `orderBy`, `addOrderBy`, `groupBy`, `addGroupBy`, `select`, `addSelect` on a query builder (from those receivers or the global `createQueryBuilder()`); `Raw(text)` in find options.
- **Sensitive actions**: `save`, `insert`, `update`, `updateAll`, `upsert`, `increment`, `decrement`, `restore`, `recover` write; `delete`, `deleteAll`, `remove`, `softDelete`, `softRemove`, `clear` delete; `find*`, `count*`, `exists*`, and the deprecated `findByIds`, `findOneById` read; `query` and the `sql` tag are `db-raw`.
- **Callbacks**: the function passed to `transaction` (on a data source, a connection or a manager) receives an `EntityManager`.
- `createConnection()` resolves to the connection; the facts name it as the call, so code that awaits it reaches them only if the resolver follows `await`, and otherwise through `types` (`DataSource`, `Connection`).
- Verified against typeorm 0.3.31 (`globals.d.ts`, `connection/Connection.d.ts`, `data-source/DataSource.d.ts`, `entity-manager/EntityManager.d.ts`, `repository/Repository.d.ts`, `query-runner/QueryRunner.d.ts`, `query-builder/SelectQueryBuilder.d.ts`, `find-options/operator/Raw.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `typeorm`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.3.31; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
