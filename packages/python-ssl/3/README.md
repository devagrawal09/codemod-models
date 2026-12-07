# @codemod-models/python-ssl-3

Python stdlib `ssl` TLS context construction. CPython 3.10 [`Lib/ssl.py`](https://github.com/python/cpython/blob/v3.10.20/Lib/ssl.py) implements `create_default_context` on top of `SSLContext`. The context's [`load_cert_chain` and `set_ciphers`](https://github.com/python/cpython/blob/v3.10.20/Modules/clinic/_ssl.c.h) configure its identity and pre-TLS-1.3 cipher list. The key and certificates are external data.

The Python audit also observes direct `minimum_version` and `maximum_version` writes and `options` writes with known `ssl.OP_NO_*` protocol flags (`=`, `|=`, `&= ~`). This includes contexts from modeled HTTPX and urllib3 factories. These are configuration edits, not the effective version policy: the bounds and flags can interact. They do not perform a handshake, prove verification, or identify negotiated algorithms. Other property writes such as `verify_mode` are not covered.
