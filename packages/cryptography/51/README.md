# @codemod-models/cryptography-51

pyca/cryptography 51: public-key keys, signatures, key agreement, ML-KEM/ML-DSA, loading and X.509. Sizes and curves have no defaults; a key made in code decides its methods.

```ts
import { cryptography } from "@codemod-models/cryptography-51";
const libraries = cryptography().security();
```

Crypto facts (`LibrarySecurity`, `ecosystem: "pypi"`) for the crypto inventory's Python pass. Api paths are dotted from the `cryptography` package, so `from cryptography.hazmat.primitives.asymmetric import rsa; rsa.generate_private_key(...)` is `hazmat.primitives.asymmetric.rsa.generate_private_key`. Arguments are Python parameters: `{ arg: 1, option: "key_size" }` is `key_size=` or the second positional argument.

| Area | What a call fixes |
| --- | --- |
| `rsa`, `dsa`, `dh` key generation | the family; the size is the required `key_size` argument (no default) |
| `ec.generate_private_key(curve)` | the curve class (`ec.SECP256R1()`), required; `EC_CURVES` maps the 11 curve classes |
| `Ed25519`/`Ed448`/`X25519`/`X448`, `MLKEM768`/`MLKEM1024`, `MLDSA44`/`65`/`87` key classes | the algorithm, fixed by the class |
| a key's `sign`, `verify`, `encrypt`, `decrypt`, `exchange`, `encapsulate`, `decapsulate` | the key that made the receiver (`fromMaker`), else the class's family with no size |
| `RSAPrivateNumbers` / `RSAPublicNumbers`, and the EC, DSA and DH numbers classes | the family; `private_key()` / `public_key()` rebuilds the key. EC public numbers take the curve class. No default size |
| `private_numbers` / `public_numbers` | key export of the components (RSA, EC, DSA, DH; not Ed25519, X25519, ML-KEM or ML-DSA) |
| a certificate, CSR or CRL `public_bytes` | certificate serialization; the object's key is data |
| `serialization.load_*`, `pkcs12`, a certificate's `public_key()` | nothing: the key material decides |
| `x509.*Builder().sign`, `SSHCertificateBuilder().sign`, `pkcs7` | the private key passed in |
| `hpke.Suite(kem, kdf, aead)` | the `hpke.KEM` member (`HPKE_KEMS`; `MLKEM768_X25519` is hybrid post-quantum) |
| Fernet, ciphers, AEADs, hashes, HMAC, KDFs, key wrap, OTP | out of scope (symmetric) |

DSA is deprecated since 51 and finite-field DH since 50; both still work and are listed.

Verified against cryptography 51.0.1 (the macOS arm64 wheel, read statically: `hazmat/primitives/asymmetric/*.py`, `hazmat/primitives/serialization/*.py`, `hazmat/primitives/hpke.py`, `x509/base.py`, `hazmat/bindings/_rust/**/*.pyi`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`; the tests check every Api path against it. The record is `docs/security-models/verification/pypi-crypto.json`.
