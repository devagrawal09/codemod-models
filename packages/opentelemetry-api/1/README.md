# @codemod-models/opentelemetry-api-1

The OpenTelemetry API: the diagnostic logger and the logs bridge write messages.

`opentelemetryApi().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks** (`log`): `diag.error`, `warn`, `info`, `debug`, `verbose` (and the same on `diag.createComponentLogger()`), and the `body` of `logs.getLogger().emit(record)`.
- Verified against @opentelemetry/api 1.10.0 (`dist/diag/types.d.cts`, `dist/logs/Logger.d.cts`, `dist/logs/LogRecord.d.cts`, `dist/index.d.cts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `@opentelemetry/api`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.10.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
