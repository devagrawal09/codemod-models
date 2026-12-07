# @codemod-models/jwa-2

jwa: JSON Web Algorithms; the name passed to `jwa(name)` fixes the algorithm.

`jwa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `jwa(name)` (the name), and `sign` / `verify` on what it returns.

It knows only `jwa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
Verified against the published 2.0.1 source; see `docs/security-models/verification/jwa-jws.json`.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
