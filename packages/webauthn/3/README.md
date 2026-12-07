# @codemod-models/webauthn-3

webauthn 3 (py_webauthn, `import webauthn`). `generate_registration_options()` offers **EdDSA**, **ES256** (P-256) and **RS256** unless `supported_pub_key_algs` is passed. EdDSA is first. ML-DSA-44/65/87 can verify a credential but are not in that default list. Authentication verify uses the stored key's algorithm. No key generation.

```ts
import { webauthn } from "@codemod-models/webauthn-3";
const libraries = webauthn().security();
```

Verified against webauthn 3.0.1 (`webauthn/registration/generate_registration_options.py:27-31,91`, `webauthn/helpers/cose.py:26-38`, `webauthn/helpers/verify_signature.py:61`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
