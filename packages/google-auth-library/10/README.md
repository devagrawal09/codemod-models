# @codemod-models/google-auth-library-10

google-auth-library 10: service-account JWTs and ID-token verification, whose algorithm Google's protocol fixes.

`googleAuthLibrary().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `JWT`, `JWTAccess`, `GoogleToken` and `GoogleAuth` service-account signing (RS256, set by the library), `GdchClient` (ES256), `verifyIdToken` and `verifySignedJwtWithCertsAsync` (RS256 or ES256 by the token), `GoogleAuth().sign` (signs through the IAM API or the local key).
- **Guards**: `verifyIdToken` rejects an invalid token (it throws).
- Same facts as the 11 model: 10.9.1 has the same `build/src/**/*.d.ts` and the same signing and verifying code (`jwtaccess.js`, `gdchclient.js`, `gtoken/jwsSign.js`, `oauth2client.js`); 11 differs in its Node.js floor and deprecation warnings.
- Verified against google-auth-library 10.9.1 (`build/src`). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `google-auth-library`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.9.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
