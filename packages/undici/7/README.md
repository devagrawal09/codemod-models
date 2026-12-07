# @codemod-models/undici-7

undici 7: `request`, `fetch`, `stream` and `pipeline` send a request to the URL they are given; `Client` and `Pool` are bound to an origin.

`undici().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL (and the `path` option) of `request`, `fetch`, `stream`, `pipeline`, `connect`, `upgrade`; the origin of `new Client(...)`, `new Pool(...)`, `new BalancedPool(...)`, `new RoundRobinPool(...)`, `new H2CClient(...)`; the URL of `new Request(...)`, `new WebSocket(...)`, `new WebSocketStream(...)`, `new EventSource(...)`.
- **Sensitive actions**: the request functions, `WebSocket`, `WebSocketStream` and `EventSource` are outbound requests.
- Same facts as undici 8: every export the 8 model names is in 7.30.5 (8 adds only `Dispatcher1Wrapper`).
- Verified against undici 7.30.5 (`index.js:72-231`, `types/index.d.ts`, `types/api.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `undici`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.30.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
