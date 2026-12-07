# @codemod-models/itsdangerous-2

itsdangerous 2: HMAC-signed tokens (HMAC-SHA1 by default). No public-key operation; loads and unsign raise on a bad signature.

```ts
import { itsdangerous } from "@codemod-models/itsdangerous-2";
const libraries = itsdangerous().security();
```

`Signer`, `TimestampSigner`, `Serializer`, `TimedSerializer`, `URLSafeSerializer` and `URLSafeTimedSerializer` and their `sign`/`dumps` and `unsign`/`loads` are `scope: "symmetric"` (an HMAC of a shared secret; SHA-1 unless `digest_method`). `unsign` and `loads` are `check` guards: they raise `BadSignature` (or `SignatureExpired`). A tier-1 library of the PyPI `crypto` pool with no public-key API (`docs/security-models/LIBRARIES.md`, rule 7).

Verified against itsdangerous 2.2.0 (`itsdangerous/__init__.py`, `signer.py`, `serializer.py`, `timed.py`, `url_safe.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
