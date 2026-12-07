# @codemod-models/josepy-2

josepy 2. `JWS.sign(payload, key, alg)` requires an algorithm object. Registered names are HS256/384/512, RS256/384/512, PS256/384/512, ES256/384/512. No default. No post-quantum algorithm. `verify` returns False on a bad signature.

```ts
import { josepy } from "@codemod-models/josepy-2";
const libraries = josepy().security();
```

Verified against josepy 2.3.0 (`josepy/jwa.py:191-216`, `josepy/jws.py:220-243,306`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
