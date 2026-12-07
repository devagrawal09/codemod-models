# @codemod-models/jsonwebtoken-9

jsonwebtoken: `verify` rejects an invalid token and `decode` verifies nothing; the `algorithm` and `algorithms` options fix the algorithm.

`jsonwebtoken().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `verify` rejects an invalid token.
- **Not guards**: `decode`.
- **Crypto operations**: `sign` (`options.header.alg`, then `options.algorithm`; without either it signs HS256), `verify` (`options.algorithms` allow-list; without it the key type picks the list).
- Verified against jsonwebtoken 9.0.3 (`sign.js`, `verify.js`) and @types/jsonwebtoken 9.0.10; see `docs/security-models/verification/crypto-kms.json`.

It knows only `jsonwebtoken`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.0.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
