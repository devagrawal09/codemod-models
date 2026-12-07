# @codemod-models/pyopenssl-26

pyOpenSSL 26 (import OpenSSL): RSA/DSA key generation, key and certificate loading, X509.sign, and SSL.Context (negotiated TLS; no peer verification until set_verify).

```ts
import { pyopenssl } from "@codemod-models/pyopenssl-26";
const libraries = pyopenssl().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `OpenSSL`):

- `crypto.PKey().generate_key(type, bits)`: `TYPE_RSA` or `TYPE_DSA` (`KEY_TYPES`), size `bits`; no defaults. Deprecated in favor of pyca/cryptography.
- `crypto.load_privatekey` / `load_publickey`, `PKey.from_cryptography_key`, `SSL.Context().use_privatekey*`: the key decides.
- `crypto.load_certificate`: certificate parse. `X509().sign(pkey, digest)`: the key decides. `X509StoreContext().verify_certificate`: the chain decides.
- `SSL.Context(method)`: TLS, negotiated by the OpenSSL build. A fresh context does not verify the peer; `set_verify(VERIFY_NONE)` is the unsafe `tls-verify` switch.

Verified against pyOpenSSL 26.5.1 (`OpenSSL/crypto.py`, `OpenSSL/SSL.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
