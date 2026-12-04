# @codemod-models/superagent-10

superagent: `request(url)`, `request(method, url)` and the method helpers send a request to the URL they are given.

`superagent().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL of the default export (the first argument, or the second when a method is given), of the method helpers on the default export and on an agent, and of `new Request(method, url)`.
- **Sensitive actions**: they are outbound requests.
- Verified against superagent 10.4.2 (`lib/node/index.js`, `lib/node/agent.js`) and `@types/superagent` 8.1.11 (the newest published types; their request surface matches 10's source); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `superagent`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.4.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
