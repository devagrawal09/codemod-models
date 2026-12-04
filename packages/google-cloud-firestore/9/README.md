# @codemod-models/google-cloud-firestore-9

The Firestore server client: document and collection methods that write and delete.

`googleCloudFirestore().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `collection().add`, `doc().set`, `doc().update`, `doc().create` and the same on `batch()` and `bulkWriter()` are `db-write`; `doc().delete`, `batch().delete`, `bulkWriter().delete` and `recursiveDelete` are `db-delete`; `get` is `db-read`; on a client from `new Firestore()` or the default export (the module itself in CommonJS).
- Verified against @google-cloud/firestore 9.4.1 (`types/firestore.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `@google-cloud/firestore`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.4.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
