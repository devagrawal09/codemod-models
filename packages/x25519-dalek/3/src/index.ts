import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const X25519: Asset = { "family": "X25519", "algorithm": "X25519", "parameters": "X25519", "key_bits": 256, "function": "key_exchange" };

/** The crate's crypto facts for the Rust pass: every key, secret and function of the crate is X25519 (RFC 7748). */
const RUST: RustCrate = {
  "crate": "x25519_dalek",
  "kind": "fixed",
  "asset": X25519,
  "note": "x25519-dalek: X25519 Diffie-Hellman only",
  "notPublicKey": "(^|::)(rand_core|X25519_BASEPOINT_BYTES)(::|$)"
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "EphemeralSecret::random_from_rng", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "x25519.rs:88; random() with the `getrandom` feature (97)" },
  { "api": "EphemeralSecret().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "consumes the secret (x25519.rs:83)" },
  { "api": "ReusableSecret::random_from_rng", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "`reusable_secrets` feature (x25519.rs:142-162)" },
  { "api": "ReusableSecret().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }] },
  { "api": "StaticSecret::random_from_rng", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "`static_secrets` feature (x25519.rs:206-226)" },
  { "api": "StaticSecret::from", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "From<[u8; 32]> (x25519.rs:247)" },
  { "api": "StaticSecret().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }] },
  { "api": "PublicKey::from", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "From<[u8; 32]> (x25519.rs:34) or From<&EphemeralSecret | &ReusableSecret | &StaticSecret> (105, 171, 255)" },
  { "api": "x25519", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "the raw RFC 7748 function (x25519.rs:390)" },
  { "api": "EphemeralSecret::new", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": X25519 }], "note": "deprecated in 2.x, removed in 3.0.0 (CHANGELOG.md:15); likewise ReusableSecret::new, StaticSecret::new" }
];

/**
 * x25519-dalek: X25519 key agreement (RFC 7748). Every call is X25519.
 *
 * ```ts
 * const crates = [...x25519Dalek().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function x25519Dalek() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "x25519-dalek", ecosystem: "crates", modules: ["x25519_dalek"], modeledFor: "2.x, 3.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default x25519Dalek;
