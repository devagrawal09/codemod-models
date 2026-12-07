# @codemod-models/socks-proxy-agent-8

socks-proxy-agent 8: an HTTP agent that connects through a SOCKS proxy; it has no security switch of its own.

`socksProxyAgent().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- No facts: the options accept no TLS setting (`SocksProxyAgentOptions` omits them); TLS to the target uses the options of the request.
- Same facts as the 10 model: 8.0.5 has the same `SocksProxyAgentOptions` and the same TLS upgrade (`tls.connect` with the request's options).
- Verified against socks-proxy-agent 8.0.5 (`dist/index.d.ts`, `dist/index.js`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-crypto-auth.json`.

It knows only `socks-proxy-agent`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.0.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
