# @codemod-models/typeorm-1

TypeORM: `query(text, parameters)` runs SQL text; repositories and the entity manager write and delete.

`typeorm().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` on a `DataSource`, an `EntityManager`, a `QueryRunner` and a `Repository` (the text).
- **Sensitive actions**: `save`, `insert`, `update`, `upsert`, `increment`, `decrement`, `restore` write; `delete`, `remove`, `softDelete`, `softRemove`, `clear` delete; `find*`, `count*`, `exists*` read; `query` is `db-raw`.

It knows only `typeorm`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.1.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
