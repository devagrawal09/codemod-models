# @codemod-models/acme-5

acme 5 (`import acme`). `ClientNetwork` signs every account POST as JWS with **RS256** unless `alg` is passed. `DNS.gen_validation` also defaults to RS256. `make_csr` signs the CSR with SHA-256. `verify_ssl` defaults to True (`False` is a tls-verify switch). No key generation and no post-quantum algorithm.

```ts
import { acme } from "@codemod-models/acme-5";
const libraries = acme().security();
```

Verified against acme 5.10.0 (`acme/client.py:614,637`, `acme/challenges.py:406`, `acme/crypto_util.py:140`, `acme/messages.py:302`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
