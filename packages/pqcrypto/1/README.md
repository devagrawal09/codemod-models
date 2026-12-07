# @codemod-models/pqcrypto-1

pqcrypto 1. Each algorithm is a submodule created at import (`from pqcrypto.kem import ml_kem_768`; `from pqcrypto.sign import ml_dsa_44`). `keygen`, `encaps`, `decaps`, `sign` and `verify` are that one parameter set. All of them are post-quantum.

```ts
import { pqcrypto } from "@codemod-models/pqcrypto-1";
const libraries = pqcrypto().security();
```

The names are `_NAME_OVERRIDES` in `pqcrypto/kem/__init__.py` and `pqcrypto/sign/__init__.py`: ML-KEM-512/768/1024, Classic McEliece, sntrup (NTRU-Prime), HQC-128/192/256, ML-DSA-44/65/87, and the twelve FIPS 205 SLH-DSA sets. `sign(..., hash_algorithm=None)` is pure mode. The native module may expose more algorithms under the same calls; those names are not in the Python source.

`py-surface.py` cannot see the import-time submodules, so `tests/surface.json` only has `kem`, `sign`, `HashAlgorithm` and `InvalidSignatureError`. The algorithm paths are checked against the name overrides, not against that file.

Verified against pqcrypto 1.0.0 (`pqcrypto/__init__.py`, `pqcrypto/kem/__init__.py:20-43`, `pqcrypto/sign/__init__.py:11-46`, `pqcrypto/_base.py`). The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
