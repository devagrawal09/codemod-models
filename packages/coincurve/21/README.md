# @codemod-models/coincurve-21

coincurve 21 (`import coincurve`): secp256k1 only. `PrivateKey()` generates a key when `secret` is absent. `sign` / `verify` hash with SHA-256 unless `hasher` is passed. `sign_schnorr` is BIP340. `ecdh` is ECDH on secp256k1.

```ts
import { coincurve } from "@codemod-models/coincurve-21";
const libraries = coincurve().security();
```

The same classes are reached as `keys.PrivateKey` / `keys.PublicKey`. No other curve. No post-quantum algorithm.

Verified against coincurve 21.0.0 (`coincurve/keys.py`, `coincurve/utils.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
