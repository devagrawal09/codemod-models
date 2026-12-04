# @codemod-models/ws-8

ws: `new WebSocket(address)` opens a connection to the address it is given.

`ws().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the address of `new WebSocket(...)` (a URL).
- **Sensitive actions**: it is an outbound request.

It knows only `ws`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.23.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
