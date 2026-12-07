# @codemod-models/rsa-4

rsa 4 (`import rsa`): `newkeys(nbits)` generates an RSA key (size required, exponent 65537). `sign` / `verify` are PKCS#1 v1.5. `encrypt` / `decrypt` are PKCS#1 v1.5.

```ts
import { rsa } from "@codemod-models/rsa-4";
const libraries = rsa().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `rsa`):

- `newkeys(nbits, accurate=True, poolsize=1, exponent=65537)` and `key.newkeys`: key generation. `nbits` is required. No post-quantum algorithm.
- `sign(message, priv_key, hash_method)` / `pkcs1.sign`: a PKCS#1 v1.5 signature. `hash_method` is required (`MD5`, `SHA-1`, `SHA-224`, `SHA-256`, `SHA-384`, `SHA-512`, `SHA3-256`, `SHA3-384`, `SHA3-512`). No default hash.
- `verify` raises on a bad signature (a `check` guard). The hash is recovered from the signature.
- `encrypt` / `decrypt`: PKCS#1 v1.5 public-key encryption.
- `PublicKey` / `PrivateKey` and `load_pkcs1*`: key import. The modulus decides the size.

Verified against rsa 4.9.1 (`rsa/__init__.py`, `rsa/key.py`, `rsa/pkcs1.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
