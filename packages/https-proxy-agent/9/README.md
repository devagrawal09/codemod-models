# @codemod-models/https-proxy-agent-9

https-proxy-agent: an HTTP agent that tunnels through a proxy; its options can turn off TLS verification of an https proxy.

`httpsProxyAgent().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Switches** (`tls-verify`): `rejectUnauthorized: false` in the options of `new HttpsProxyAgent(...)` (the connection to the proxy).
- Verified against https-proxy-agent 9.1.0 (`dist/index.d.ts`, `dist/index.js`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `https-proxy-agent`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.1.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
