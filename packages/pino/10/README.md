# @codemod-models/pino-10

pino: a JSON logger; its level methods write a message and merged object.

`pino().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks** (`log`): `fatal`, `error`, `warn`, `info`, `debug`, `trace` of a logger from `pino()` (default or named export) and of its `child()`.
- Verified against pino 10.4.0 (`pino.d.ts` `LogFn`, `BaseLogger`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `pino`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.4.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
