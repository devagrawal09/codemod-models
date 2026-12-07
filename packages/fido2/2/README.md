# @codemod-models/fido2-2

fido2 2 (`import fido2`). `Fido2Server` offers `CoseKey.supported_algorithms()`, **ES256** (P-256) first, then EdDSA, ES384, ES512, PS256, RS256, ES256K, and **ML-DSA-44/65/87** when cryptography exports them. There is no algorithm argument. `CoseKey.parse` requires an alg. `PinProtocolV1.encapsulate` is P-256 ECDH. `authenticate_complete` verifies with the credential's key.

```ts
import { fido2 } from "@codemod-models/fido2-2";
const libraries = fido2().security();
```

Verified against fido2 2.2.1 (`fido2/cose.py:123-137,147`, `fido2/server.py:149-154,371`, `fido2/ctap2/pin.py:113`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
