# @codemod-models/httpx-0.28

Pinned to the PyPI **httpx 0.28.1** wheel; read `httpx/__init__.py`, `_api.py`, `_client.py`, `_transports/{__init__,default}.py`, and `_config.py` without importing the package. `Client`/`AsyncClient` and the default transport constructors take `cert` and `verify`. The context factory handles `verify` and calls `load_cert_chain` for the deprecated `cert` option (except for the deprecated CA-path `verify` branch, which returns early). Custom transports manage their own TLS; proxy/mounted transports can have separate policies.

Top-level request and stream helpers accept `verify`, not `cert`; instance request methods accept neither. Context construction and mutation stay at the context's source; passing it to a client is a TLS configuration boundary, not evidence of a particular negotiated cipher, key exchange group, or successful verification.
