# @codemod-models/helmet-8

helmet: middleware that sets security headers; it rejects nothing.

`helmet().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `helmet(...)` and its per-header middleware set headers and reject nothing.
- **Switches** (`headers`): `contentSecurityPolicy: false`, `strictTransportSecurity: false` (or `hsts: false`), `xFrameOptions: false` (or `frameguard: false`).
- Verified against helmet 8.3.0 (`index.d.cts` `HelmetOptions`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `helmet`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.3.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
