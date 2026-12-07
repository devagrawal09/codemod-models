# @codemod-models/python-jose-3

python-jose 3 (import jose): jwt.encode / jws.sign default to HS256, decode / verify read an algorithms allow-list (none given: the header's alg), jwe.encrypt defaults to dir.

```ts
import { pythonJose } from "@codemod-models/python-jose-3";
const libraries = pythonJose().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `jose`):

- `jwt.encode(claims, key, algorithm="HS256")`, `jws.sign(payload, key, headers, algorithm="HS256")`: the `algorithm` argument (JWA names) signs; with none, HS256 (the `absent` rule: out of scope).
- `jwt.decode(token, key, algorithms=None, options=...)`, `jws.verify(token, key, algorithms, verify=True)`: `check` guards reading the `algorithms` allow-list; with `algorithms=None` the header's alg is accepted. `options={"verify_signature": False}` and `verify=False` are the unsafe `jwt-verify` switches.
- `jwe.encrypt(..., algorithm="dir")`: `dir` (symmetric) by default; RSA1_5 / RSA-OAEP / RSA-OAEP-256 are public-key. `jwk.construct(key_data, algorithm=None)`: the argument, else the JWK's `alg`.

Verified against python-jose 3.5.0 (`jose/jwt.py`, `jose/jws.py`, `jose/jwe.py`, `jose/jwk.py`, `jose/constants.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
