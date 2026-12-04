# @codemod-models/firebase-admin-14

firebase-admin: `verifyIdToken` and `verifySessionCookie` reject an invalid caller; Firestore, user and storage calls write and delete.

`firebaseAdmin().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `getAuth().verifyIdToken`, `getAuth().verifySessionCookie` (the promise rejects on an invalid token).
- **Sensitive actions**: Firestore `add`, `set`, `update`, `create` (on a document, a `batch()` and a `bulkWriter()`) write and `delete`, `recursiveDelete` delete; `get` reads; `createUser`, `updateUser`, `deleteUser`, `deleteUsers`, `importUsers`, `setCustomUserClaims`, `revokeRefreshTokens` are admin actions.
- firebase-admin 14 has only the modular API (`firebase-admin/auth`, `firebase-admin/firestore`); the namespaced `admin.auth()` and `admin.firestore()` are gone.
- Verified against firebase-admin 14.5.1 (`lib/auth/base-auth.d.ts`, `lib/firestore/index.d.ts`, `lib/index.d.ts`) and @google-cloud/firestore 9.4.1 (`types/firestore.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `firebase-admin`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 14.5.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
