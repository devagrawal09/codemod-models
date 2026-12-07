# @codemod-models/signxml-5

signxml 5 (`import signxml`). `XMLSigner()` signs **RSA-SHA256** and digests SHA256 unless `signature_algorithm` is passed. ML-DSA-44/65/87 are opt-in, not the default. `XMLVerifier.verify` raises `InvalidSignature`. SHA-1 methods are refused at construction.

```ts
import { signxml } from "@codemod-models/signxml-5";
const libraries = signxml().security();
```

Verified against signxml 5.4.0 (`signxml/signer.py:107-108`, `signxml/algorithms.py:94-113`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
