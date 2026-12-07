# @codemod-models/djangorestframework-simplejwt-5

```ts
import { simpleJwt } from "@codemod-models/djangorestframework-simplejwt-5";
const libraries = simpleJwt().security();
```

The Python package imports as `rest_framework_simplejwt`. The model follows explicit `backends.TokenBackend(algorithm, signing_key, verifying_key, ..., jwk_url=...)` construction into `encode`, `decode`, and `get_verifying_key`. SimpleJWT delegates key preparation and JWT operations to PyJWT. The configured algorithm controls both signing and the single-entry verification allow-list; the token header does not override that list. HMAC (`HS256`, `HS384`, `HS512`) is outside a public-key audit.

`TokenBackend` has no constructor algorithm default. The Django settings-backed singleton uses `SIMPLE_JWT["ALGORITHM"]`, defaulting to `HS256` with Django's `SECRET_KEY`. This model does not evaluate Django settings or resolve the singleton behind higher-level token subclasses and DRF views.

Verified against the SimpleJWT 5.5.1 sdist (`rest_framework_simplejwt/backends.py:27–81,117–177`, `settings.py:18–25`, `state.py:4–13`) and PyJWT 2.15.1 (`jwt/algorithms.py:126–172`). See `docs/security-models/verification/pypi-simplejwt.json` for the source pin. The model tests check that the named APIs exist in the sdist's extracted surface.
