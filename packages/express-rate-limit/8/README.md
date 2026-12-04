# @codemod-models/express-rate-limit-8

express-rate-limit: middleware that limits how often a client may call; it is not an authentication guard.

`expressRateLimit().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `rateLimit(...)` (also the default export) is rejecting middleware that proves `rate-limit`, not authentication. An auth audit does not count it. Its `skip` option lets requests through unlimited.
- Verified against express-rate-limit 8.7.5 (`dist/index.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `express-rate-limit`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.7.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
