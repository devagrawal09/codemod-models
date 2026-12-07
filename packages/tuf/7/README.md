# @codemod-models/tuf-7

tuf 7 (`import tuf`). `Metadata.sign` uses a securesystemslib `Signer`. The algorithm is the signer's. This package does not generate keys.

```ts
import { tuf } from "@codemod-models/tuf-7";
const libraries = tuf().security();
```

Verified against tuf 7.0.1 (`tuf/api/metadata.py:349`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
