# @codemod-models/pysaml2-7

pysaml2 7 (`import saml2`). `DefaultSignature` signs **RSA-SHA1** and digests **SHA-1** unless `sign_alg` / `digest_alg` (or the config's `signing_algorithm` / `digest_algorithm`) is set. Assertion encryption defaults to **TripleDES** (`des-192`) and RSA-OAEP with SHA-1. `verify_ssl_cert` defaults to False. No post-quantum algorithm.

```ts
import { pysaml2 } from "@codemod-models/pysaml2-7";
const libraries = pysaml2().security();
```

Verified against pysaml2 7.5.5 (`saml2/xmldsig/__init__.py:24,49`, `saml2/entity.py:143-144`, `saml2/sigver.py:1773-1776,1837-1838`, `saml2/config.py:186`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
