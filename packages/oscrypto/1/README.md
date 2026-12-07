# @codemod-models/oscrypto-1

oscrypto 1 (`import oscrypto`). `generate_pair` requires the algorithm and the size or curve; there is no default. `rsa_oaep_encrypt` is OAEP with **SHA-1**. `TLSSession()` allows **TLS 1.0**, **TLS 1.1** and TLS 1.2. No post-quantum algorithm.

```ts
import { oscrypto } from "@codemod-models/oscrypto-1";
const libraries = oscrypto().security();
```

Verified against oscrypto 1.3.0 (`oscrypto/_openssl/asymmetric.py:291,372,913`, `oscrypto/_openssl/tls.py:141-142,441-442`; mac and win match). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`, plus names re-exported inside `if backend()` (that script only walks module-level statements). The package was not imported. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
