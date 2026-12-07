# @codemod-models/passlib-1

passlib 1: password hashing. `CryptContext.hash` / `verify` and the handlers are out of a public-key inventory. No key generation, signature or key agreement.

```ts
import { passlib } from "@codemod-models/passlib-1";
const libraries = passlib().security();
```

The model exists because `passlib` is in the PyPI `crypto` pool below the tier-1 cut (`docs/security-models/LIBRARIES.md`): an import of it is known, not "not modeled".

Verified against passlib 1.9.6 (`passlib/context.py`, `passlib/handlers/`, `passlib/totp.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
