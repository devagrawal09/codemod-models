# @codemod-models/jwks-rsa-4

jwks-rsa: a JSON Web Key Set client; the fetched key set, not code, decides each key's algorithm.

`jwksRsa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `jwksClient(options)` and `new JwksClient(options)`, their `getSigningKey`, `getSigningKeys`, `getKeys`, and `getPublicKey` of a signing key; the secret providers `expressJwtSecret`, `passportJwtSecret`, `hapiJwt2Key`, `hapiJwt2KeyAsync`, `koaJwtSecret`. All are key imports from a JWKS endpoint: the key set is data fetched at run time, so no algorithm or size is in code and each call is listed for review, not confirmed.
- **What it accepts**: JWKs with `use` `sig` or no `use`, and `kty` `RSA`, `EC` or `OKP` (`src/utils.js:38-40`). A key's algorithm is its `alg`; without one, RS256 for RSA, ES256/ES384/ES512 for P-256/P-384/P-521, EdDSA for Ed25519/Ed448, and any other curve is skipped (`src/utils.js:4-33`). The secret providers serve a key only when the token header's `alg` is RS256/384/512, PS256/384/512, ES256/384/512 or EdDSA (`src/integrations/config.js:1-12`): every one quantum-vulnerable, never HS*.
- **Defaults**: `cache: true`, `rateLimit: false`, `timeout: 30000` (`src/JwksClient.js:9-14`); `cacheMaxAgeFallback` (new in 4.1) keeps serving a stale key while the endpoint is down, only when set. None changes an algorithm.
- **Inert**: the error classes `ArgumentError`, `JwksError`, `JwksRateLimitError`, `SigningKeyNotFoundError`.
- Differences from the 3 model: 4.x dropped secp256k1 (ES256K) from both the JWK mapping and the providers' allow-list, and is built on jose 6 (3.x on jose 4).
- Verified against jwks-rsa 4.1.0 (`index.d.ts`, `src/index.js`, `src/JwksClient.js`, `src/utils.js`, `src/integrations/*.js`, `src/wrappers/cache.js`); see docs/security-models/verification/crypto-tier2.json.

It knows only `jwks-rsa`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through default, namespace and named, aliased imports (`import { JwksClient as Client }`). It does
not check that the table is complete.
