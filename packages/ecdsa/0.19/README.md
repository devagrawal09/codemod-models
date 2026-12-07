# @codemod-models/ecdsa-0.19

ecdsa 0.19 (`import ecdsa`). `SigningKey.generate()` defaults to **NIST192p** (P-192) and **SHA-1** when `curve` and `hashfunc` are not passed. `sign` uses the key's curve and that hash. `ECDH` has no default curve.

```ts
import { ecdsa } from "@codemod-models/ecdsa-0.19";
const libraries = ecdsa().security();
```

`ECDSA_CURVES` is the curve objects the package exports (NIST, secp256k1, the short SECP curves, Brainpool, Ed25519, Ed448). Ed25519 and Ed448 sign as EdDSA. `verify` raises `BadSignatureError` (a `check` guard). No post-quantum algorithm.

Verified against ecdsa 0.19.2 (`ecdsa/keys.py:810,1457`, `ecdsa/curves.py`, `ecdsa/ecdh.py:53,112`, `ecdsa/__init__.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
