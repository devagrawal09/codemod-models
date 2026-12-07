# @codemod-models/open-8

open 8: `open(target)` hands a URL, a file or an app name to the operating system's opener.

`open().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the target of `open(...)`, the `app.name` option of its second argument and the name of `openApp(...)` (a program chosen by the value).
- **Sensitive actions**: both are `exec`.
- Same facts as open 11; 8 is CommonJS (`const open = require('open')`, `open.openApp`), which reaches the same paths.
- Verified against open 8.4.2 (`index.d.ts`, `index.js`: `module.exports = open`, `open.openApp`, `open.apps`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `open`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.4.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
