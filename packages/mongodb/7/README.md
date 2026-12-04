# @codemod-models/mongodb-7

The MongoDB Node.js driver: collection methods that write, delete and read, and the filter arguments that take query operators.

`mongodb().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `insertOne`, `insertMany`, `updateOne`, `updateMany`, `replaceOne`, `findOneAndUpdate`, `findOneAndReplace`, `bulkWrite`, `createIndex` are `db-write`; `deleteOne`, `deleteMany`, `findOneAndDelete`, `drop`, `dropIndex`, `dropIndexes`, `dropDatabase`, `dropCollection` are `db-delete`; `find`, `findOne`, `aggregate`, `countDocuments`, `distinct` are `db-read`; `db().command` is `db-raw`.
- **Sinks**: the filter of every query, update and delete method (the first argument; the second for `distinct`, whose first is a field name), the pipeline of `aggregate`, and the command of `db().command` (`nosql`).
- Verified against mongodb 7.10.0 (`mongodb.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `mongodb`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.10.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
