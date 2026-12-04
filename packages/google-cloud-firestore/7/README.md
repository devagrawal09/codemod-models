# @codemod-models/google-cloud-firestore-7

The Firestore server client 7: document and collection methods that write and delete.

`googleCloudFirestore().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `collection().add`, `doc().set`, `doc().update`, `doc().create` and the same on `batch()` and `bulkWriter()` are `db-write`; `doc().delete`, `batch().delete`, `bulkWriter().delete` and `recursiveDelete` are `db-delete`; `get` is `db-read`; on a client from `new Firestore()` or the default export.
- Same facts as the 9 client: `Firestore`, `CollectionReference`, `DocumentReference`, `WriteBatch`, `BulkWriter` and `Query` declare the same methods (9 adds only `pipeline` and `alwaysUseImplicitOrderBy` on `Firestore`).
- Verified against @google-cloud/firestore 7.11.6 (`types/firestore.d.ts`, `build/src/index.js`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `@google-cloud/firestore`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.11.6; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
