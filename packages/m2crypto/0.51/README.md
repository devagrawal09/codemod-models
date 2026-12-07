# @codemod-models/m2crypto-0.51

m2crypto 0.51 (`import M2Crypto`). `RSA.sign` and `verify` default to **SHA-256**. `gen_key` requires the bit size and exponent. `EC.gen_params` requires a curve. `Context(protocol="tls")` floors at TLS 1.2 unless `weak_crypto` is set. `set_verify(0)` is `verify_none`. No post-quantum algorithm.

```ts
import { m2crypto } from "@codemod-models/m2crypto-0.51";
const libraries = m2crypto().security();
```

Verified against M2Crypto 0.51.0 (`src/M2Crypto/RSA.py:266,363`, `EC.py:331`, `SSL/Context.py:49,69`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
