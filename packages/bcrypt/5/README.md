# @codemod-models/bcrypt-5

bcrypt 5 (PyPI): password hashing only. No public-key operation: every call is out of a public-key inventory.

```ts
import { bcrypt } from "@codemod-models/bcrypt-5";
const libraries = bcrypt().security();
```

`hashpw`, `checkpw` and `kdf` (bcrypt_pbkdf) are `scope: "symmetric"`; `gensalt` is inert. The model exists because `bcrypt` is in tier 1 of the PyPI `crypto` pool (`docs/security-models/LIBRARIES.md`, rule 7): an import of it is known, not "not modeled".

Verified against bcrypt 5.1.0 (`bcrypt/__init__.py`, `bcrypt/__init__.pyi`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
