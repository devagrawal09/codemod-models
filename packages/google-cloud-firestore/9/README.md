# @codemod-models/google-cloud-firestore-9

The Firestore server client: document and collection methods that write and delete.

`googleCloudFirestore().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `collection().add`, `doc().set`, `doc().update`, `doc().create` are `db-write`; `doc().delete` and `recursiveDelete` are `db-delete`; `get` is `db-read`.

It knows only `@google-cloud/firestore`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.4.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
