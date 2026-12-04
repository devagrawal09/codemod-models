# @codemod-models/winston-3

winston: a logger; `log` and its level methods write a message and metadata.

`winston().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks** (`log`): `log`, `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly` of `createLogger()`, of its `child()`, and of the default logger (`winston.info(...)`).
- Verified against winston 3.19.0 (`index.d.ts` `LogMethod`, `LeveledLogMethod`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `winston`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.19.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
