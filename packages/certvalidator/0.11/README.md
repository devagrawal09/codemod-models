# @codemod-models/certvalidator-0.11

certvalidator 0.11 (`import certvalidator`). `CertificateValidator.validate_tls` checks a chain. The algorithm is the certificate's. No key generation.

```ts
import { certvalidator } from "@codemod-models/certvalidator-0.11";
const libraries = certvalidator().security();
```

Verified against certvalidator 0.11.1 (`certvalidator/__init__.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
