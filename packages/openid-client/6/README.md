# @codemod-models/openid-client-6

openid-client 6: OpenID Connect and OAuth 2 client; which calls verify ID tokens, sign client assertions, DPoP proofs and request objects, and what fixes their algorithm.

`openidClient().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**:
  - ID token verification is configured on `discovery(server, clientId, metadata)`, `new Configuration(server, clientId, metadata)` and `dynamicClientRegistration(server, metadata)`: the expected `alg` is the metadata's `id_token_signed_response_alg` (read with the `jwa` vocabulary).
  - Calls that turn on or perform JWS signature checks with the issuer's JWKS keys: `enableNonRepudiationChecks`, `implicitAuthentication`, `useIdTokenResponseType`, `useCodeIdTokenResponseType`, `enableDetachedSignatureResponseChecks`, `useJwtResponseMode` (JARM).
  - Signing with a key the code gives: `PrivateKeyJwt(key)` (private_key_jwt client assertions), `getDPoPHandle(config, keyPair)` (DPoP proofs), `buildAuthorizationUrlWithJAR(config, params, key)` (request objects). The key decides the JWS `alg`: RSA-PSS to PS*, RSASSA-PKCS1-v1_5 to RS*, ECDSA to ES256/384/512 by curve, Ed25519, ML-DSA-44/65/87.
  - `randomDPoPKeyPair(alg, { modulusLength })`: DPoP key generation.
  - `enableDecryptingResponses(config, encs, ...keys)`: JWE decryption with RSA-OAEP or ECDH-ES keys (P-256 or X25519).
- **Defaults**:
  - Without `id_token_signed_response_alg` the expected ID token `alg` is the issuer's `id_token_signing_alg_values_supported`, else RS256 (`checkSigningAlgorithm`, oauth4webapi 3.8.9 `build/index.js:1395,2028-2063`). RS256 is the fallback only when the issuer does not advertise a list, so it is not a rule. JARM and JWT introspection use the same fallback (`:1590,1867`).
  - A back-channel ID token (from `authorizationCodeGrant`, `refreshTokenGrant` and the other grants) has its claims checked but its signature checked only after `enableNonRepudiationChecks` (`build/index.js:711,767-781`): TLS authenticates the issuer.
  - `randomDPoPKeyPair()` with no `alg` makes an ES256 (P-256) key (`build/index.js:166-172`); RS*/PS* keys default to `modulusLength` 2048 (oauth4webapi `build/index.js:2212-2224`).
  - `ClientSecretJwt` signs HS256 with the client secret (oauth4webapi `build/index.js:511-517`).
- **Post-quantum**: oauth4webapi accepts ML-DSA-44, ML-DSA-65 and ML-DSA-87 JWS algorithms (`build/index.js:1681-1700`): an `id_token_signed_response_alg` of `ML-DSA-65`, `randomDPoPKeyPair("ML-DSA-65")` or an ML-DSA key given to `PrivateKeyJwt` is PQ-safe (family ML-DSA in the `jwa` vocabulary).
- **Out of scope**: `ClientSecretJwt` (HS256), `calculatePKCECodeChallenge` (SHA-256), `randomPKCECodeVerifier`, `randomNonce`, `randomState`.
- **Inert**: the other client authentication methods (`ClientSecretPost`, `ClientSecretBasic`, `None`, `TlsClientAuth`), the grants and endpoint calls (`authorizationCodeGrant`, `refreshTokenGrant`, `clientCredentialsGrant`, `genericGrantRequest`, the device and CIBA calls, `fetchUserInfo`, `tokenIntrospection`, `tokenRevocation`, `fetchProtectedResource`), URL builders, JWKS cache helpers, `Configuration().serverMetadata`/`clientMetadata`, `ClientError`, and `Strategy` from `openid-client/passport`. Their public-key work is recorded where the configuration sets it (client authentication, DPoP, signature checks).
- Not modeled: openid-client 5 (the `Issuer`/`Client` class API; about 10M weekly downloads against 19M for 6). The repository rule models the latest and the most-used major, both 6 here.
- Verified against openid-client 6.9.1 (`build/index.d.ts`, `build/index.js`, `build/passport.d.ts`, `package.json` exports) and its dependency oauth4webapi 3.8.9 (`build/index.js`); see docs/security-models/verification/crypto-tier2.json.

It knows only `openid-client`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through namespace and named, aliased imports (`import { discovery as discover }`), and the
`openid-client/passport` subpath. It does not check that the table is complete.
