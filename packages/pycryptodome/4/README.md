# @codemod-models/pycryptodome-4

pycryptodome 4 (import Crypto): RSA, DSA, ECC, ElGamal, ML-KEM, ML-DSA, SLH-DSA and X-Wing keys; signature and encryption schemes made by new(key); ECDH and HPKE. No size, curve or parameter set has a default.

```ts
import { pycryptodome } from "@codemod-models/pycryptodome-4";
const libraries = pycryptodome().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `Crypto`). Api paths are dotted from `Crypto` without it: `Crypto.PublicKey.RSA.generate` is `PublicKey.RSA.generate`. A keyword-only parameter is `{ arg: -1, option }`.

| Call | What it fixes |
| --- | --- |
| `PublicKey.RSA.generate(bits)`, `DSA.generate(bits)`, `ElGamal.generate(bits, randfunc)` | the family; the size is `bits` (required) |
| `PublicKey.ECC.generate(curve=...)`, `ECC.construct(curve=...)` | the curve name (`ECC_CURVES`: every alias in `PublicKey/_point.py`, NIST, secp256k1, Ed25519/Ed448, X25519/X448) |
| `PublicKey.MLKEM` / `MLDSA` / `SLHDSA` `.generate(param_set=...)` | the parameter set (`MLKEM_SETS`, `MLDSA_SETS`, `SLHDSA_SETS`) |
| `PublicKey.Hybrid.generate(param_set=MLKEM768_X25519)` | X-Wing (ML-KEM-768 + X25519) |
| `*.import_key`, `construct` | the family (RSA, DSA, ML-*); the data decides the size or set; `ECC.import_key` the data decides all |
| `Signature.pkcs1_15` / `pss` / `DSS` / `eddsa` / `mldsa` / `slhdsa` `.new(key)`, `Cipher.PKCS1_OAEP` / `oaep` / `PKCS1_v1_5` `.new(key)` | the scheme; the key decides family (DSS, eddsa) and size; `.sign` / `.verify` / `.encrypt` / `.decrypt` read the maker |
| `Protocol.DH.key_agreement(...)`, `Protocol.HPKE.new(receiver_key=...)` | the keys decide (ECDH, X25519, X448, ML-KEM, hybrid) |
| Ciphers, hashes, MACs, KDFs, Shamir, `get_random_bytes` | out of scope (symmetric) |

`pycryptodomex` (the same API under `Cryptodome`) is below the tier-1 cut and is not modeled.

Verified against pycryptodome 4.7.0 (`Crypto/PublicKey/*.py`, `Crypto/Signature/*.py`, `Crypto/Cipher/PKCS1_OAEP.py`, `oaep.py`, `PKCS1_v1_5.py`, `Crypto/Protocol/DH.py`, `HPKE.py`, `KDF.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py` (SelfTest left out). The record is `docs/security-models/verification/pypi-crypto.json`.
