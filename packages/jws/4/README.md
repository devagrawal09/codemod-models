# @codemod-models/jws-4

jws: JSON Web Signatures; the header's `alg` fixes the algorithm.

`jws().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign` and `createSign` (`header.alg`), `verify` (the `algorithm` argument), `createVerify` (`algorithm`). `decode` and `isValid` do no cryptography.

It knows only `jws`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
