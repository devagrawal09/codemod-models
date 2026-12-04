# @codemod-models/open-11

open: `open(target)` hands a URL, a file or an app name to the operating system's opener.

`open().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the target of `open(...)`, the `app.name` option of its second argument and the name of `openApp(...)` (a program chosen by the value).
- **Sensitive actions**: both are `exec`.
- Verified against open 11.0.4 (`index.d.ts`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `open`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 11.0.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
