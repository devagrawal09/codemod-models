# @codemod-models/ed25519-1

ed25519 1 (`import ed25519`): `create_keypair()` makes an Ed25519 signing key. `SigningKey.sign` and `VerifyingKey.verify` are Ed25519. No other curve.

```ts
import { ed25519 } from "@codemod-models/ed25519-1";
const libraries = ed25519().security();
```

`create_keypair(entropy=os.urandom)` is key generation (a 32-byte seed). `SigningKey(sk_s)` and `VerifyingKey(vk_s)` import a key. `verify` raises `BadSignatureError` (a `check` guard). The same names exist under `keys`.

Verified against ed25519 1.5 (`src/ed25519/__init__.py`, `src/ed25519/keys.py`; the package publishes an sdist only). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
