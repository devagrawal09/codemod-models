# @codemod-models/openidconnect-4

openidconnect: ID token verification. Default allow-list is RS256; discovery can replace it.

```ts
import { openidconnect } from "@codemod-models/openidconnect-4";
const facts = openidconnect().security();
```

**Verification entry points.** `IdToken::claims` (borrowed) and `IdToken::into_claims` (owned) invoke the supplied `IdTokenVerifier`. `UserInfoJsonWebToken::claims` verifies a signed UserInfo JWT with its supplied verifier; `UserInfoRequest::request` and `request_async` only use it for a JWT response, not for plain JSON. Both generic token types and their `core` aliases are modeled. The token, verifier and issuer's keys determine the actual signature algorithm; the claims methods don't imply RS256. Local aliases for a generic token can still hide the receiver type from the Rust pass.

`IdToken::signing_alg` reads the unverified JOSE header and `signing_key` selects a compatible JWK. Neither checks the signature. `AccessTokenHash::from_token` and `AuthorizationCodeHash::from_code` compute token/code digests, not public-key operations. The separate `IdToken::new` and `UserInfoJsonWebToken::new` APIs sign claims using the provided key and algorithm.

Verified against Warpgate's locked openidconnect 4.1.0 (published archive matched Cargo.lock SHA-256): `src/id_token/mod.rs` (token signing, verification and header/key access), `src/verification/mod.rs` (verifiers, algorithm allow-list, key selection and signature check), `src/user_info.rs` (signed JWT and conditional HTTP response), `src/core/mod.rs` and `src/core/jwk/mod.rs` (type aliases and built-in key operations), and `src/types/mod.rs` (`at_hash`/`c_hash`).
