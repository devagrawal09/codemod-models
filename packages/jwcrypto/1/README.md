# @codemod-models/jwcrypto-1

jwcrypto 1. `JWK.generate(kty="RSA")` is 2048 bits unless `size` is passed. `kty="EC"` with no `crv` is P-256. `JWS.add_signature` has no default `alg`. ML-DSA-44/65/87 are post-quantum and join `default_allowed_algs` when cryptography provides them.

```ts
import { jwcrypto } from "@codemod-models/jwcrypto-1";
const libraries = jwcrypto().security();
```

Verified against jwcrypto 1.6.3 (`jwcrypto/jwk.py:414-487,560-567`, `jwcrypto/jws.py:37-48,469`, `jwcrypto/jwa.py:265-1037`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
