# @codemod-models/liboqs-python-0.16

liboqs-python 0.16 (`import oqs`). `KeyEncapsulation(alg_name)`, `Signature(alg_name)` and `StatefulSignature(alg_name)` are post-quantum. There is no default mechanism and no classical algorithm.

```ts
import { liboqsPython } from "@codemod-models/liboqs-python-0.16";
const libraries = liboqsPython().security();
```

`alg_name` is a liboqs mechanism. The wheel does not embed the list: 0.16.0.2 installs liboqs 0.16.0 (`oqs.py:173-176`). `OQS_KEMS` / `OQS_SIGS` spell out that release's ML-KEM, ML-DSA and Falcon names, plus `XMSS-sha2_20_512` from `serialize.py`. Any other mechanism string is still a liboqs algorithm (`family: "OQS"`, which the crypto inventory marks post-quantum).

Verified against liboqs-python 0.16.0.2 (`oqs/oqs.py:405,463,518,651,737,1057`, `oqs/serialize.py`) and liboqs 0.16.0 `docs/algorithms/{kem/ml_kem,sig/ml_dsa,sig/falcon}.yml` parameter-set names. `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
