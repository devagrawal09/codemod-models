# @codemod-models/firebase-admin-14

firebase-admin: `verifyIdToken` and `verifySessionCookie` reject an invalid caller; Firestore, user and storage calls write and delete.

`firebaseAdmin().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `verifyIdToken`, `verifySessionCookie` (they throw on an invalid token).
- **Sensitive actions**: Firestore `add`, `set`, `update`, `create` write and `delete` deletes; `createUser`, `updateUser`, `deleteUser`, `setCustomUserClaims` are admin actions.

It knows only `firebase-admin`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 14.5.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
