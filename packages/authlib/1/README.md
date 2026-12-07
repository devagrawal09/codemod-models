# @codemod-models/authlib-1

authlib 1 (`import authlib`). `RSAKey.generate_key()` is **2048** bits (exponent 65537). `ECKey.generate_key()` is **P-256**. `OKPKey.generate_key()` is **Ed25519**. `JsonWebKey.generate_key` and `jwt.encode` have no default algorithm: `alg` in the header is required.

```ts
import { authlib } from "@codemod-models/authlib-1";
const libraries = authlib().security();
```

`client_secret_jwt_sign` defaults to **HS256**. `private_key_jwt_sign`, `JWTBearerTokenGenerator` and `generate_id_token` default to **RS256**. `decode` / `deserialize` raise `BadSignatureError` (a `check` guard). No post-quantum algorithm. `authlib.jose` is deprecated in 1.9 in favor of joserfc; the OAuth token generators sign through joserfc, and the `alg` they pass is still this library's default.

Verified against authlib 1.9.11 (`authlib/jose/rfc7518/rsa_key.py:90`, `ec_key.py:99`, `rfc8037/okp_key.py:92`, `rfc7515/jws.py:269`, `oauth2/rfc7523/assertion.py:57,63`, `rfc9068/token.py:37`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
