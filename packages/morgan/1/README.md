# @codemod-models/morgan-1

morgan: request-logging middleware; it rejects nothing.

`morgan().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `morgan(...)` and `morgan.token`, `format`, `compile` reject nothing. The line it writes is built from the request by the format, not from an argument in code.
- Verified against morgan 1.12.1 and @types/morgan 1.9.10 (`index.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `morgan`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.12.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
