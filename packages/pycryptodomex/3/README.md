# @codemod-models/pycryptodomex-3

pycryptodomex 3 (`import Cryptodome`): the pycryptodome API under `Cryptodome` instead of `Crypto`. RSA, DSA, ECC (NIST, Ed25519/Ed448, X25519/X448), ElGamal, `new(key)` signature and encryption schemes, ECDH and HPKE.

```ts
import { pycryptodomex } from "@codemod-models/pycryptodomex-3";
const libraries = pycryptodomex().security();
```

Api paths omit `Cryptodome`, the same way the pycryptodome model omits `Crypto`. No key size or curve has a default. OAEP uses SHA-1 unless `hashAlgo` is passed. HPKE KEMs are NIST P-256/384/521, X25519 and X448.

3.24 has no ML-KEM, ML-DSA, SLH-DSA or secp256k1. Those are pycryptodome 4 (`Crypto`), not this package.

Verified against pycryptodomex 3.24.2 (`Cryptodome/PublicKey/_point.py:31-44`, `RSA.py:457`, `ECC.py:582`, `DSA.py:436`, `ElGamal.py:34`, `Cipher/PKCS1_OAEP.py:67-70`, `Protocol/HPKE.py:374-398`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py` (SelfTest left out). The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
