# @codemod-models/firebase-admin-13

firebase-admin 13: `verifyIdToken` and `verifySessionCookie` reject an invalid caller, through `getAuth()` or the namespaced `admin.auth()`; Firestore, user and storage calls write and delete.

`firebaseAdmin().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `verifyIdToken`, `verifySessionCookie` on `getAuth()`, `admin.auth()`, `admin.initializeApp(...).auth()` and `admin.app(...).auth()` (the promise is rejected when the token is not valid, `lib/auth/base-auth.d.ts`). Without `checkRevoked` a revoked token still passes.
- **Sensitive actions**: Firestore `add`, `set`, `update`, `create` (on a document, a `batch()` and a `bulkWriter()`) write and `delete`, `recursiveDelete` delete; `get` reads; on `getFirestore()`, `initializeFirestore()`, `admin.firestore()`, `admin.initializeApp().firestore()`, `admin.app().firestore()`. `createUser`, `updateUser`, `deleteUser`, `deleteUsers`, `importUsers`, `setCustomUserClaims`, `revokeRefreshTokens` on each auth receiver are admin actions.
- firebase-admin 13 has both APIs: the modular one of 14 (`firebase-admin/auth`, `firebase-admin/firestore`) and the namespaced one (`import admin from 'firebase-admin'`, `admin.auth()`, `admin.firestore()`, `admin.initializeApp()`), which 14 removed.
- Verified against firebase-admin 13.10.0 (`lib/index.d.ts`, `lib/default-namespace.d.ts`, `lib/firebase-namespace-api.d.ts`, `lib/auth/auth-namespace.d.ts`, `lib/auth/base-auth.d.ts`, `lib/auth/index.d.ts`, `lib/firestore/firestore-namespace.d.ts`, `lib/firestore/index.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `firebase-admin`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 13.10.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
