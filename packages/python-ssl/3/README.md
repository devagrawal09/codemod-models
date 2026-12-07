# @codemod-models/python-ssl-3

Python stdlib `ssl` TLS context construction. CPython 3.10 [`Lib/ssl.py`](https://github.com/python/cpython/blob/v3.10.20/Lib/ssl.py) implements `create_default_context` on top of `SSLContext`. Construction configures defaults, but does not perform a TLS handshake, prove that later verification happens, or identify the negotiated algorithms. This model does not cover property assignments such as `verify_mode`.
