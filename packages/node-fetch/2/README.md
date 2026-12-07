# @codemod-models/node-fetch-2

node-fetch 2: `fetch(url, options)` sends a request to the URL it is given.

`nodeFetch().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL of `fetch(...)` (the module itself, also `.default`) and of `new Request(...)`.
- **Sensitive actions**: `fetch` is an outbound request.
- Same facts as node-fetch 3; 2 is CommonJS (`const fetch = require('node-fetch')`), which reaches the same paths.
- Verified against node-fetch 2.7.0 (`lib/index.js`: `module.exports = exports = fetch`, `exports.default`, `exports.Request`; `lib/index.mjs`) and `@types/node-fetch` 2.6.13. The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `node-fetch`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.7.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
