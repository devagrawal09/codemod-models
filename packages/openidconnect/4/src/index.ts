import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const RS256: Asset = { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256", "key_bits": null, "function": "signature" };
const RS384: Asset = { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-384", "key_bits": null, "function": "signature" };
const RS512: Asset = { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-512", "key_bits": null, "function": "signature" };
const PS256: Asset = { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-256", "key_bits": null, "function": "signature" };
const PS384: Asset = { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-384", "key_bits": null, "function": "signature" };
const PS512: Asset = { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-512", "key_bits": null, "function": "signature" };
const ES256: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-256 with SHA-256", "parameters": "P-256", "key_bits": 256, "function": "signature" };
const ES384: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };
const ED: Asset = { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" };
const HMAC = (bits: 256 | 384 | 512): Asset => ({ "family": "HMAC", "algorithm": `HMAC with SHA-${bits}`, "key_bits": null, "function": "other" });

/**
 * Allow-list when the caller does not pass one. `JwtClaimsVerifier::new` sets `allowed_algs` to
 * `[rsa_sha_256()]`, which is `CoreJwsSigningAlgorithm::RsaSsaPkcs1V15Sha256` (verification/mod.rs:136-143,
 * core/mod.rs:695-697). `IdTokenVerifier::new_public_client` and `new_confidential_client` both call that
 * (verification/mod.rs:555-592). `Client::id_token_verifier` keeps it only when `id_token_signing_algs` is
 * `None` (`Client::new`, client.rs:197); `Client::from_provider_metadata` replaces it with the issuer's
 * `id_token_signing_alg_values_supported` (client.rs:272-276, 642-661).
 */
const DEFAULT_NOTE = "the library default when no allow-list is set: RS256 only (JwtClaimsVerifier::new, verification/mod.rs:138-143). Client::from_provider_metadata replaces that with the issuer's id_token_signing_alg_values_supported (client.rs:272-276, 658-661). A call with no algorithm constant does not show which";

const RUST: RustCrate = {
  "crate": "openidconnect",
  "kind": "jwt",
  "note": "openidconnect: ID token signatures are checked against an allow-list (default RS256); the token's alg and the issuer JWKS key decide which of RS*, PS*, ES256, ES384, Ed25519 or HS* it is",
  "notPublicKey": "(^|::)(PkceCodeChallenge|PkceCodeVerifier|CsrfToken|Nonce|AccessToken|AccessTokenHash|RefreshToken|AuthorizationCode|AuthorizationCodeHash|ClientSecret|ClientId|RedirectUrl|Scope|AuthType|http|url|reqwest|ureq|curl|EndpointSet|EndpointNotSet|EndpointMaybeSet|DeviceCode|UserCode|CoreHmacKey)(::|$)",
  "constants": [
    { "pattern": "RsaSsaPkcs1V15Sha256\\b", "asset": RS256, "note": "verify and CoreRsaPrivateSigningKey::sign (core/jwk/mod.rs:185-196, 569-580). The modulus is the key's" },
    { "pattern": "RsaSsaPkcs1V15Sha384\\b", "asset": RS384, "note": "the modulus is the key's" },
    { "pattern": "RsaSsaPkcs1V15Sha512\\b", "asset": RS512, "note": "the modulus is the key's" },
    { "pattern": "RsaSsaPssSha256\\b", "asset": PS256, "note": "the modulus is the key's. Signing uses PSS salt = hash length (core/jwk/mod.rs:608-619)" },
    { "pattern": "RsaSsaPssSha384\\b", "asset": PS384, "note": "the modulus is the key's" },
    { "pattern": "RsaSsaPssSha512\\b", "asset": PS512, "note": "the modulus is the key's" },
    { "pattern": "EcdsaP256Sha256\\b", "asset": ES256, "note": "verify only (core/jwk/mod.rs:308-315, core/crypto.rs:111-124). No EC private-key signer in this crate. The enum doc says unsupported; the verify match does support it" },
    { "pattern": "EcdsaP384Sha384\\b", "asset": ES384, "note": "verify only (core/jwk/mod.rs:317-324, core/crypto.rs:126-138)" },
    { "pattern": "EcdsaP521Sha512\\b", "asset": { "family": "ECDSA", "algorithm": "ECDSA P-521 with SHA-512", "parameters": "P-521", "key_bits": 521, "function": "signature" }, "note": "the enum has the variant; verify_signature returns UnsupportedAlg (core/jwk/mod.rs:337-341). P-521 in verify_ec_signature is also UnsupportedAlg (core/crypto.rs:140-142)" },
    { "pattern": "EdDsa\\b", "asset": ED, "note": "verify accepts Ed25519 only (core/jwk/mod.rs:326-335, core/crypto.rs:158-172). CoreEdDsaPrivateSigningKey::from_ed25519_pem imports a PEM key; it does not generate one (core/jwk/mod.rs:484-500)" },
    { "pattern": "HmacSha256\\b", "asset": HMAC(256), "note": "symmetric (HMAC): outside a public-key inventory. Verified with the client secret (core/jwk/mod.rs:263-276)" },
    { "pattern": "HmacSha384\\b", "asset": HMAC(384), "note": "symmetric (HMAC)" },
    { "pattern": "HmacSha512\\b", "asset": HMAC(512), "note": "symmetric (HMAC)" },
    { "pattern": "CoreJwsSigningAlgorithm::None\\b|JwsSigningAlgorithm::None\\b", "asset": { "family": "none", "algorithm": "none", "key_bits": null, "function": "signature" }, "note": "verify_signature returns UnsupportedAlg for none (core/jwk/mod.rs:337-341)" },
    { "pattern": "insecure_disable_signature_check|new_insecure_without_verification", "asset": { "family": "none", "algorithm": "signature check disabled", "key_bits": null, "function": "signature" }, "note": "IdTokenVerifier::insecure_disable_signature_check / new_insecure_without_verification skip the signature (verification/mod.rs:381-382, 563-575). Expiration is still checked" },
    { "pattern": "id_token_verifier\\b|IdTokenVerifier::new_(public|confidential)_client\\b", "asset": RS256, "note": DEFAULT_NOTE }
  ],
  "exports": [
    "Client", "IdToken", "IdTokenClaims", "IdTokenVerifier", "UserInfoJsonWebToken", "UserInfoVerifier",
    "core::CoreClient", "core::CoreIdToken", "core::CoreIdTokenVerifier",
    "core::CoreUserInfoJsonWebToken", "core::CoreUserInfoVerifier",
    "core::CoreJwsSigningAlgorithm", "core::CoreJsonWebKey", "core::CoreRsaPrivateSigningKey", "core::CoreEdDsaPrivateSigningKey",
    "PkceCodeChallenge", "CsrfToken", "Nonce"
  ]
};

// The public generic token types and the built-in aliases have the same verification entry points.
const TOKEN_CLAIMS: CryptoOp[] = [
  ...["IdToken", "core::CoreIdToken"].flatMap((receiver) =>
    ["claims", "into_claims"].map((method): CryptoOp => ({
      api: `${receiver}().${method}`,
      operation: "jwt-verify",
      function: "signature",
      protocol: "OIDC",
      key: 0,
      algorithm: [{ fromKey: true }],
      note: "Verifies using the supplied IdTokenVerifier. Unless signature checking is disabled, the allow-list, token header and verifier's keys decide the algorithm; no unconditional RS256.",
    }))),
  ...["UserInfoJsonWebToken", "core::CoreUserInfoJsonWebToken"].map((receiver): CryptoOp => ({
    api: `${receiver}().claims`,
    operation: "jwt-verify",
    function: "signature",
    protocol: "OIDC",
    key: 0,
    algorithm: [{ fromKey: true }],
    note: "Verifies the signed UserInfo JWT with the supplied UserInfoVerifier.",
  })),
];

const TOKEN_SIGNING: CryptoOp[] = ["IdToken", "core::CoreIdToken", "UserInfoJsonWebToken", "core::CoreUserInfoJsonWebToken"].map(
  (receiver): CryptoOp => ({
    api: `${receiver}::new`,
    operation: "jwt-sign",
    function: "signature",
    protocol: "OIDC",
    payload: 0,
    key: 1,
    algorithm: [{ from: 2, names: {
      RsaSsaPkcs1V15Sha256: RS256, RsaSsaPkcs1V15Sha384: RS384, RsaSsaPkcs1V15Sha512: RS512,
      RsaSsaPssSha256: PS256, RsaSsaPssSha384: PS384, RsaSsaPssSha512: PS512, EdDsa: ED,
      HmacSha256: "symmetric", HmacSha384: "symmetric", HmacSha512: "symmetric",
    } }, { fromKey: true }],
    note: "Signs the claims with the supplied PrivateSigningKey and the selected algorithm. Built-in signers cover RSA, Ed25519 and HMAC; implementations supplied by callers can differ.",
  }),
);

const CRYPTO: CryptoOp[] = [
  ...TOKEN_CLAIMS,
  ...TOKEN_SIGNING,
  { "api": "Client().id_token_verifier", "operation": "jwt-verify", "function": "signature", "protocol": "OIDC", "algorithm": [{ "fixed": RS256 }], "note": DEFAULT_NOTE },
  { "api": "IdTokenVerifier::new_public_client", "operation": "jwt-verify", "function": "signature", "protocol": "OIDC", "algorithm": [{ "fixed": RS256 }], "note": "verification/mod.rs:555-560, via JwtClaimsVerifier::new" },
  { "api": "IdTokenVerifier::new_confidential_client", "operation": "jwt-verify", "function": "signature", "protocol": "OIDC", "algorithm": [{ "fixed": RS256 }], "note": "verification/mod.rs:583-592. HS* needs this client secret" },
  { "api": "CoreRsaPrivateSigningKey::from_pem", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": RS256 }], "key": 0, "note": "PKCS#1 PEM (core/jwk/mod.rs:547-556). Signs RS256/384/512 and PS256/384/512; the alg argument decides. No key generation" },
  { "api": "CoreEdDsaPrivateSigningKey::from_ed25519_pem", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ED }], "key": 0, "note": "core/jwk/mod.rs:484-488" },
  { "api": "PkceCodeChallenge::new_random_sha256", "operation": "other", "scope": "symmetric", "note": "re-exported from oauth2. SHA-256 of a random verifier, not a public key" },
  { "api": "IdTokenVerifier::new_insecure_without_verification", "operation": "jwt-verify", "function": "signature", "protocol": "OIDC", "note": "skips signature, audience and issuer checks (verification/mod.rs:563-575)" }
];

/**
 * openidconnect: OpenID Connect relying party. ID token verification defaults to RS256; discovery can replace that
 * list. The crate verifies RS*, PS*, ES256, ES384, Ed25519 and HS* itself (rsa, p256, p384, ed25519-dalek, hmac).
 *
 * ```ts
 * const crates = [...openidconnect().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function openidconnect() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "openidconnect", ecosystem: "crates", modules: ["openidconnect"], modeledFor: "4.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default openidconnect;
