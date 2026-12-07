# @codemod-models/node-fetch-3

node-fetch: `fetch(url, options)` sends a request to the URL it is given.

`nodeFetch().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL of `fetch(...)` and of `new Request(...)`.
- **Sensitive actions**: `fetch` is an outbound request.
- Verified against node-fetch 3.3.2 (`@types/index.d.ts`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `node-fetch`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.3.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
