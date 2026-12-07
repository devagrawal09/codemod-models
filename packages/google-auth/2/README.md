# @codemod-models/google-auth-2

google-auth 2 (google.auth, google.oauth2): RS256/ES signers and verifiers, JWT encode/decode, ID-token verification, service-account and IAM signing.

```ts
import { googleAuth } from "@codemod-models/google-auth-2";
const libraries = googleAuth().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, modules `google.auth` and `google.oauth2`). Api paths are dotted from `google` without it: `google.auth.crypt.RSASigner.from_string` is `auth.crypt.RSASigner.from_string`.

- `crypt.RSASigner` / `RSAVerifier` (and `from_string`, `from_service_account_info`, `from_service_account_file`): RS256 (PKCS#1 v1.5, SHA-256); the key decides the size.
- `crypt.EsSigner` / `EsVerifier` (and the `ES256*` subclasses): ES384 on a P-384 key, else ES256.
- `crypt.verify_signature(message, signature, certs, verifier_cls=RSAVerifier)`: RSA unless `verifier_cls` is passed (the `absent` rule).
- `jwt.encode(signer, payload)`: the signer's algorithm. `jwt.decode(token, certs, verify=True)` and `id_token.verify_token` / `verify_oauth2_token` / `verify_firebase_token`: `check` guards; `verify=False` is the unsafe `jwt-verify` switch.
- Service-account credentials (`oauth2.service_account`, `auth.jwt`): RS256 with the key file. GDCH service accounts: ES256. Impersonated and compute-engine ID-token credentials and `iam.Signer` sign through IAM signBlob: `managed` (the key is Google's).

Verified against google-auth 2.63.3 (`google/auth/crypt/*.py`, `google/auth/jwt.py`, `google/auth/iam.py`, `google/auth/_service_account_info.py`, `google/oauth2/id_token.py`, `google/oauth2/service_account.py`, `google/oauth2/gdch_credentials.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
