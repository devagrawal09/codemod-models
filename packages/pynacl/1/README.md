# @codemod-models/pynacl-1

PyNaCl 1 (import nacl): signing is Ed25519, public boxes are X25519 with XSalsa20-Poly1305; secret boxes, hashes and pwhash are symmetric.

```ts
import { pynacl } from "@codemod-models/pynacl-1";
const libraries = pynacl().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `nacl`); every public-key call fixes its algorithm:

- `signing.SigningKey` (`generate`, `sign`), `signing.VerifyKey` (`verify`): Ed25519.
- `public.PrivateKey` (`generate`, `from_seed`), `public.PublicKey`, `public.Box` (`encrypt`, `decrypt`, `shared_key`), `public.SealedBox`: X25519 (with XSalsa20-Poly1305).
- `bindings.crypto_sign*`: Ed25519; `bindings.crypto_box*`, `crypto_kx_*`, `crypto_scalarmult`: X25519.
- `secret.SecretBox`, `secret.Aead`, `hash.*`, `hashlib.*`, `pwhash.*`, `utils.random`: out of scope (symmetric).

Verified against PyNaCl 1.6.2 (`nacl/signing.py`, `nacl/public.py`, `nacl/bindings/__init__.py`, `nacl/secret.py`, `nacl/hash.py`, `nacl/pwhash/`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
