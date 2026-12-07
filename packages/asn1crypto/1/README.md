# @codemod-models/asn1crypto-1

asn1crypto 1 parses ASN.1 (keys, certificates, CMS). It does not generate keys, sign or verify. The model exists so an import is known, not "not modeled".

```ts
import { asn1crypto } from "@codemod-models/asn1crypto-1";
const libraries = asn1crypto().security();
```

Verified against asn1crypto 1.5.1 (`asn1crypto/x509.py`, `asn1crypto/keys.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
