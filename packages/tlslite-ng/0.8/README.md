# @codemod-models/tlslite-ng-0.8

tlslite-ng 0.8 (`import tlslite`). `HandshakeSettings` allows **TLS 1.0**, offers **secp256r1** as `defaultCurve`, and includes 3DES, CBC, static RSA and SHA-1 signatures. Hybrid ML-KEM groups (`x25519mlkem768`, `secp256r1mlkem768`, `secp384r1mlkem1024`) are offered when kyber_py is installed. `handshakeClientCert` does not validate the server certificate unless a checker is passed. `hashAndSign` defaults to **SHA-1**. No post-quantum signature.

```ts
import { tlsliteNg } from "@codemod-models/tlslite-ng-0.8";
const libraries = tlsliteNg().security();
```

Verified against tlslite-ng 0.8.2 (`tlslite/handshakesettings.py:41-43,414,417,461`, `tlslite/tlsconnection.py:309,316`, `tlslite/utils/rsakey.py:67`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
