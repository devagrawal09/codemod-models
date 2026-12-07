# @codemod-models/python3-saml-1

python3-saml 1 (`import onelogin.saml2`). Signing defaults to **RSA-SHA256** and digest **SHA-256**. A redirect signature with no `SigAlg` is verified as **RSA-SHA1**. Certificate fingerprints default to **SHA-1**. `rejectDeprecatedAlgorithm` defaults to False, so SHA-1 signatures are accepted. No post-quantum algorithm.

```ts
import { python3Saml } from "@codemod-models/python3-saml-1";
const libraries = python3Saml().security();
```

Verified against python3-saml 1.16.0 (`onelogin/saml2/settings.py:310-316,326`, `onelogin/saml2/auth.py:689`, `onelogin/saml2/utils.py:496,698,790`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
