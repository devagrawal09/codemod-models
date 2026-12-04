# @codemod-models/jwt-decode-4

jwt-decode: reads a JWT's payload or header without verifying it. It is not a guard.

`jwtDecode().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `jwtDecode` reads a token without verifying it (`scope: "symmetric"`, outside a public-key inventory).
- **Not a guard**: a decoded token proves nothing about who sent it.
- Version 4 exports `jwtDecode` by name; version 3's default export is not modeled.
- Verified against jwt-decode 4.0.0 (`build/esm/index.d.ts`, `build/esm/index.js`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `jwt-decode`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
