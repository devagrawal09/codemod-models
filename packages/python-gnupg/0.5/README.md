# @codemod-models/python-gnupg-0.5

python-gnupg 0.5 (`import gnupg`). Wraps the gpg binary. `GPG.gen_key_input()` defaults to Key-Type RSA and Key-Length 2048 unless `key_curve` is passed. `sign`, `verify`, `encrypt` and `decrypt` use whatever key gpg has. This package does not name a post-quantum algorithm.

```ts
import { pythonGnupg } from "@codemod-models/python-gnupg-0.5";
const libraries = pythonGnupg().security();
```

Verified against python-gnupg 0.5.7 (`gnupg.py:1388,1521,2006,2020-2038,2214`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
