import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/**
 * No public-key operation. PKCE is a SHA-256 (or, behind a non-default feature, plain) hash.
 * `client_secret_jwt` / `private_key_jwt` are a FIXME, not implemented (src/endpoint.rs:110).
 * `notPublicKey: "."` so `PkceCodeChallenge::new_random_sha256` is not reported as keygen.
 */
const RUST: RustCrate = {
  "crate": "oauth2",
  "kind": "pki",
  "note": "oauth2: no public-key cryptography. PKCE is SHA-256 (default) or plain (pkce-plain feature, not default). Client authentication is HTTP Basic or request-body secret only",
  "notPublicKey": "."
};

const CRYPTO: CryptoOp[] = [
  { "api": "PkceCodeChallenge::new_random_sha256", "operation": "other", "scope": "symmetric", "note": "SHA-256 of the base64url verifier string generated from 32 random bytes, method S256 (src/types.rs:435-455,471-498). Not a public key" },
  { "api": "PkceCodeChallenge::new_random_plain", "operation": "other", "scope": "symmetric", "note": "pkce-plain feature, not default (src/types.rs:507-514, Cargo.toml). Method plain" }
];

/**
 * oauth2 5: OAuth 2 client. No public-key cryptography of its own. PKCE defaults to SHA-256.
 * `private_key_jwt` is not implemented.
 *
 * ```ts
 * const crates = [...oauth2().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function oauth2() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{
      library: { name: "oauth2", ecosystem: "crates", modules: ["oauth2"], modeledFor: "5.x" },
      rust: RUST,
      crypto: CRYPTO,
      none: "oauth2 performs no public-key operation. PKCE is SHA-256 (or plain, behind a non-default feature). client_secret_jwt and private_key_jwt are not implemented (src/endpoint.rs:110)",
    }],
  };
}

export default oauth2;
