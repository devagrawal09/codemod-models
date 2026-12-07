# @codemod-models/typeorm-1

TypeORM: `query(text, parameters)` and query-builder conditions take SQL text; repositories and the entity manager write and delete.

`typeorm().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` on a `DataSource`, an `EntityManager`, a `QueryRunner` and a `Repository` (the text); the text of `where`, `andWhere`, `orWhere`, `having`, `andHaving`, `orHaving`, `orderBy`, `addOrderBy`, `groupBy`, `addGroupBy`, `select`, `addSelect` on a query builder; `Raw(text)` in find options.
- **Sensitive actions**: `save`, `insert`, `update`, `updateAll`, `upsert`, `increment`, `decrement`, `restore`, `recover` write; `delete`, `deleteAll`, `remove`, `softDelete`, `softRemove`, `clear` delete; `find*`, `count*`, `exists*` read; `query` and the `sql` tag are `db-raw`.
- TypeORM 1 removed the global `getRepository`, `getManager` and `getConnection`; code still calling them is on 0.3.
- Verified against typeorm 1.1.4 (`data-source/DataSource.d.ts`, `entity-manager/EntityManager.d.ts`, `repository/Repository.d.ts`, `query-builder/SelectQueryBuilder.d.ts`, `globals.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `typeorm`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.1.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
