# @codemod-models/pgpy-0.6

pgpy 0.6 (`import pgpy`). `PGPKey.new(algorithm, size)` requires both; there is no default algorithm or size. RSA uses exponent 65537. `sign` uses the key's algorithm and defaults the hash to **SHA256**. Public-key `encrypt` wraps a session key; the session cipher defaults to the key's first preference, else **TripleDES**. Passphrase `encrypt` defaults to **AES256**. No post-quantum algorithm.

```ts
import { pgpy } from "@codemod-models/pgpy-0.6";
const libraries = pgpy().security();
```

Verified against PGPy 0.6.0 (`pgpy/pgp.py:1587,1934,2535,1211`, `pgpy/constants.py:248-273`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
