# @codemod-models/pyjwt-2

PyJWT 2 (`import jwt`): encode signs (HS256 when no algorithm is given), decode verifies against an algorithms allow-list and raises on a bad token.

```ts
import { pyjwt } from "@codemod-models/pyjwt-2";
const libraries = pyjwt().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `jwt`):

- `encode(payload, key, algorithm=..., headers=...)`, also on `PyJWT()` and `PyJWS()`: a JWT signature. `headers["alg"]` wins over `algorithm`; when neither is passed PyJWT signs **HS256** (the `absent` rule: out of scope), or with a PyJWK key's own algorithm.
- `decode` / `decode_complete(jwt, key, algorithms=[...], options=...)`: a JWT verification read from the `algorithms` allow-list, then the key. A `check` guard (raises on a bad token). `options={"verify_signature": False}` is the unsafe `jwt-verify` switch.
- `PyJWK(jwk_data, algorithm=None)`, `PyJWKSet`, `PyJWKClient().get_signing_key*`: key import; the JWK decides.
- `PYJWT_ALGORITHMS` is PyJWT's own `alg` table (`ES521` is its alias for ES512).

Verified against PyJWT 2.15.1 (`jwt/api_jwt.py`, `jwt/api_jws.py`, `jwt/api_jwk.py`, `jwt/jwks_client.py`, `jwt/algorithms.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
