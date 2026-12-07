# @codemod-models/urllib3-2

Pinned to the PyPI **urllib3 2.6.3** wheel; read `urllib3/{__init__,poolmanager,connectionpool,connection}.py` and `util/{__init__,ssl_}.py` without importing the package. Pool manager keywords reach the HTTPS pool/connection; `connection._ssl_wrap_socket_and_match_hostname` forwards the resulting settings and the socket wrapper calls `load_cert_chain` only when a certificate file is provided. A key file alone does not load a client identity.

The context factory and the socket wrapper accept an OpenSSL cipher list for pre-TLS-1.3 suites; pools don't accept a standalone `ciphers` option. A supplied context takes precedence over version options for its origin connection. TLS version bounds and cipher strings are policy, not proof of a negotiated algorithm. This model doesn't infer settings hidden inside arbitrary keyword splats or subclass overrides.
