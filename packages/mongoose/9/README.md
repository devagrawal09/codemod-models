# @codemod-models/mongoose-9

Mongoose 9: model and document methods that write, delete and read, and the filter arguments that take query operators.

`mongoose().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: on a model, `create`, `insertMany`, `insertOne`, `bulkWrite`, `bulkSave`, `updateOne`, `updateMany`, `replaceOne`, `findOneAndUpdate`, `findByIdAndUpdate`, `findOneAndReplace` are `db-write`; `deleteOne`, `deleteMany`, `findOneAndDelete`, `findByIdAndDelete` are `db-delete`; `find*`, `countDocuments`, `estimatedDocumentCount`, `distinct`, `exists`, `aggregate`, `findAndCount` are `db-read`. On a document, `save`, `updateOne`, `replaceOne` write and `deleteOne` deletes.
- **Sinks**: the filter of every model query, update and delete method (the first argument; the second for `distinct`), the pipeline of `aggregate`, and `$where` (`nosql`).
- **Sanitizers**: `sanitizeFilter` (`nosql`).
- Models declared in another file reach these facts through `types` (`Model`, `Document`, `HydratedDocument`). A document made with `new Model(data)` is the path `model()()`; the security-facts resolver does not follow a member of a call's call yet, so the document facts are reached only through `types` until it does.
- Verified against mongoose 9.13.2 (`types/models.d.ts`, `types/document.d.ts`, `types/index.d.ts`, `index.js`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `mongoose`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.13.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
