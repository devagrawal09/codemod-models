# @codemod-models/mongoose-8

Mongoose 8: model and document methods that write, delete and read, and the filter arguments that take query operators.

`mongoose().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: on a model, `create`, `insertMany`, `insertOne`, `bulkWrite`, `bulkSave`, `updateOne`, `updateMany`, `replaceOne`, `findOneAndUpdate`, `findByIdAndUpdate`, `findOneAndReplace` are `db-write`; `deleteOne`, `deleteMany`, `findOneAndDelete`, `findByIdAndDelete` are `db-delete`; `find*`, `countDocuments`, `estimatedDocumentCount`, `distinct`, `exists`, `aggregate` are `db-read`. On a document, `save`, `updateOne`, `replaceOne` write and `deleteOne` deletes.
- **Sinks**: the filter of every model query, update and delete method (the first argument; the second for `distinct`), the pipeline of `aggregate`, and `$where` (`nosql`).
- **Sanitizers**: `sanitizeFilter` (`nosql`).
- Same facts as Mongoose 9 except `findAndCount`, which 8 does not have. Models declared in another file reach these facts through `types` (`Model`, `Document`, `HydratedDocument`).
- Verified against mongoose 8.24.12 (`types/models.d.ts`, `types/document.d.ts`, `types/index.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `mongoose`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.24.12; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
