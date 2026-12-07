# @codemod-models/debug-4

debug: a namespaced logger; the function `debug(ns)` returns writes its arguments to stderr.

`debug().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks** (`log`): the format and arguments of a logger from `debug(ns)` or `debug(ns).extend(sub)`.
- Verified against debug 4.4.3 and @types/debug 4.1.13 (`index.d.ts` `Debugger`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `debug`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.4.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
