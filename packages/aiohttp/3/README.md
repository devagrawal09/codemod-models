# @codemod-models/aiohttp-3

Pinned to the PyPI **aiohttp 3.13.3** wheel; read `aiohttp/{__init__,client,client_reqrep,connector}.py` without importing the package. The request helpers and `ClientSession` HTTP/WebSocket methods forward `ssl` to the request. The default TCP connector uses the request's override first, then the connector policy. The deprecated `verify_ssl`, `ssl_context`, and `fingerprint` parameters also feed this policy.

`ssl=False` skips certificate verification on a TLS connection; it does not turn HTTPS or WSS into plaintext. Client identity, versions and ciphers belong to the supplied context, not separate arguments to these APIs. This does not infer settings inside arbitrary keyword splats or custom connectors.
