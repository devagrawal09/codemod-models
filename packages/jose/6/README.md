# @codemod-models/jose-6

jose: JWT, JWS, JWE and JWK operations: which calls verify a token (and reject an invalid one), and how each fixes its algorithm.

`jose().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `jwtVerify`, `compactVerify`, `flattenedVerify`, `generalVerify`, `jwtDecrypt` reject an invalid token by throwing.
- **Not guards**: `decodeJwt`, `decodeProtectedHeader`.
- **Crypto operations**: signing and encryption classes (the `alg` of `setProtectedHeader`), verification and decryption calls (the `algorithms` and `keyManagementAlgorithms` allow-lists), key import, export and generation (the `alg` argument, a JWK's `alg`, `modulusLength` and `crv`), JWKS helpers.
- Verified against jose 6.2.19 (`dist/types`); see `docs/security-models/verification/crypto-kms.json`. jose 6 also signs with ML-DSA (`ML-DSA-44/65/87`), which the shared `jwa` vocabulary does not list yet.

It knows only `jose`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.2.19; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
