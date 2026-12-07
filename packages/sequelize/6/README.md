# @codemod-models/sequelize-6

Sequelize 6: `query(sql, { replacements | bind })` runs SQL text; `literal` puts text into a statement; models write, delete and read.

`sequelize().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `query` on a `Sequelize` (the SQL text, or `query` of a `{ query, values }` object); `literal` (static and on an instance).
- **Sanitizers**: `escape` on a `Sequelize`.
- **Sensitive actions**: `query` is `db-raw`; on a model from `define()` or `model()`, `create`, `bulkCreate`, `update`, `upsert`, `findOrCreate`, `increment`, `decrement`, `restore` write, `destroy`, `truncate`, `drop` delete, `find*`, `count`, `max`, `min`, `sum`, `aggregate` read; on an instance from `build()`, `save`, `update` write and `destroy` deletes; the query interface's bulk helpers write and delete.
- Models declared as `class User extends Model` are reached through `types` only when the receiver's declared type names `Model`.
- Verified against sequelize 6.37.8 (`types/`, `lib/sequelize.js`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `sequelize`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.37.8; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
