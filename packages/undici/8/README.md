# @codemod-models/undici-8

undici: `request`, `fetch`, `stream` and `pipeline` send a request to the URL they are given; `Client` and `Pool` are bound to an origin.

`undici().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL (and the `path` option) of `request`, `fetch`, `stream`, `pipeline`, `connect`, `upgrade`; the origin of `new Client(...)`, `new Pool(...)`, `new BalancedPool(...)`, `new RoundRobinPool(...)`, `new H2CClient(...)`; the URL of `new Request(...)`, `new WebSocket(...)`, `new WebSocketStream(...)`, `new EventSource(...)`.
- **Sensitive actions**: the request functions, `WebSocket`, `WebSocketStream` and `EventSource` are outbound requests.
- Verified against undici 8.14.1 (`types/index.d.ts`, `types/api.d.ts`, `types/fetch.d.ts`, `types/client.d.ts`, `types/pool.d.ts`, `types/websocket.d.ts`, `types/eventsource.d.ts`, `index.js`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `undici`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.14.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
