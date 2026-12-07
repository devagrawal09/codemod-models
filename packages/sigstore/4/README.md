# @codemod-models/sigstore-4

sigstore 4 (`import sigstore`). `Signer.sign_artifact` hashes with SHA-256 and signs ECDSA. There is no algorithm argument. No post-quantum signature in this package.

```ts
import { sigstore } from "@codemod-models/sigstore-4";
const libraries = sigstore().security();
```

Verified against sigstore 4.6.0 (`sigstore/sign.py:211,255`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
