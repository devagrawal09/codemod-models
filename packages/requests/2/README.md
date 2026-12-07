# @codemod-models/requests-2

Pinned to the PyPI **requests 2.32.5** wheel; read `requests/__init__.py`, `api.py`, `sessions.py`, and `adapters.py` without importing the package. The public helpers forward keyword options to `Session.request`; the session passes `cert` to its adapter (including `Session.send` for a prepared request). The default HTTPS adapter configures urllib3 with `cert_file` and, for a split identity, `key_file`.

Only explicitly supplied client identities are modeled. A custom adapter or plain HTTP can bypass TLS, and a PEM path does not reveal its key's algorithm. This does not infer identities from `session.cert = …` or unpacked keyword dictionaries, or treat Requests' CA-bundle `verify` as an SSLContext parameter.
