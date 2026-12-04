# @codemod-models/google-auth-library-11

google-auth-library: service-account JWTs and ID-token verification, whose algorithm Google's protocol fixes.

`googleAuthLibrary().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `JWT`, `JWTAccess`, `GoogleToken` and `GoogleAuth` service-account signing (RS256, set by the library), `GdchClient` (ES256), `verifyIdToken` and `verifySignedJwtWithCertsAsync` (RS256 or ES256 by the token), `GoogleAuth().sign` (signs through the IAM API or the local key).
- **Guards**: `verifyIdToken` rejects an invalid token (it throws).
- Verified against google-auth-library 11.3.4 (`build/src`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `google-auth-library`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 11.3.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
