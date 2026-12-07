# @codemod-models/oauthlib-4

oauthlib 4 (`import oauthlib`). `Client()` signs OAuth 1 with **HMAC-SHA1** unless `signature_method` is passed. `RSA-SHA1`, `RSA-SHA256` and `RSA-SHA512` are RSASSA-PKCS1-v1_5 and only run when that method is chosen. `generate_signed_token`, `verify_signed_token` and `ServiceApplicationClient.prepare_request_body` are hardcoded **RS256**. No key generation and no post-quantum algorithm.

```ts
import { oauthlib } from "@codemod-models/oauthlib-4";
const libraries = oauthlib().security();
```

Verified against oauthlib 4.0.1 (`oauthlib/oauth1/rfc5849/__init__.py:96,187`, `oauthlib/common.py:212,221`, `oauthlib/oauth2/rfc6749/clients/service_application.py:179`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
