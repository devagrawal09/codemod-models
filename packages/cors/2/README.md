# @codemod-models/cors-2

cors: middleware that sets CORS headers; it rejects nothing, and its `origin` option decides who may read responses.

`cors().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `cors(...)` sets headers and rejects nothing.
- **Switches** (`cors`): `origin: true` or `"*"`. The danger is the pair with `credentials: true`, which one switch cannot say; browsers refuse `"*"` with credentials, so `true` is the one that matters.
- Verified against cors 2.8.6 (README) and @types/cors 2.8.19 (`index.d.ts` `CorsOptions`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `cors`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.8.6; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
