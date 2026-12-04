# @codemod-models/axios-1

axios: every request helper sends a request to the URL, or the `url` and `baseURL` options, it is given.

`axios().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL argument and the `url` and `baseURL` options of `axios(...)`, `request`, `get`, `delete`, `head`, `options`, `post`, `put`, `patch`, `query` and the form helpers, on the default export and on an instance from `create`.
- **Propagators**: `getUri` (it builds the URL string and sends nothing).
- **Sensitive actions**: they are outbound requests.
- Verified against axios 1.22.0 (`index.d.ts`, `lib/core/Axios.js`, README); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `axios`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.22.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
