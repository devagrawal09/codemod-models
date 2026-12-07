# @codemod-models/securesystemslib-1

securesystemslib 1 (`import securesystemslib`). `CryptoSigner.generate_rsa()` is **RSASSA-PSS SHA-256** and **3072** bits. `generate_ecdsa()` is **P-256**. `generate_mldsa()` is **ML-DSA-65**. `generate_ed25519()` is Ed25519.

```ts
import { securesystemslib } from "@codemod-models/securesystemslib-1";
const libraries = securesystemslib().security();
```

Verified against securesystemslib 1.6.0 (`securesystemslib/signer/_crypto_signer.py:359,401,429`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
