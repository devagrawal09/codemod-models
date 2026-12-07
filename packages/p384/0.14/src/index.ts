import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const ECDSA: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };
const ECDH: Asset = { "family": "ECDH", "algorithm": "ECDH P-384", "parameters": "P-384", "key_bits": 384, "function": "key_exchange" };

/** The crate's crypto facts for the Rust pass: one curve, P-384; `ecdsa::*` is ECDSA, `ecdh::*` is ECDH, `SecretKey` / `PublicKey` are either. */
const RUST: RustCrate = {
  "crate": "p384",
  "kind": "curve",
  "asset": { "family": "EC", "algorithm": "P-384", "parameters": "P-384", "key_bits": 384 },
  "note": "p384: NIST P-384 for ECDSA (`ecdsa` module, SHA-384) or ECDH (`ecdh` module)",
  "notPublicKey": "(^|::)(hash2curve|test_vectors|U384|FieldBytes|Scalar|NonZeroScalar|AffinePoint|ProjectivePoint|CompressedPoint|Sec1Point)(::|$)",
  "traits": ["Signer", "Verifier", "DigestSigner", "DigestVerifier", "PrehashSigner", "PrehashVerifier", "RandomizedSigner"]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "ecdsa::SigningKey::generate", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "`Generate` trait (`getrandom` feature; ecdsa.rs:22-30)" },
  { "api": "ecdsa::SigningKey::from_bytes", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }] },
  { "api": "ecdsa::SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "the `Signer` trait (`p384::ecdsa::signature::Signer`); SHA-384 (ecdsa.rs:69-70)" },
  { "api": "ecdsa::SigningKey().verifying_key", "operation": "key-export", "function": "signature", "algorithm": [{ "fixed": ECDSA }] },
  { "api": "ecdsa::VerifyingKey::from_sec1_bytes", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }] },
  { "api": "ecdsa::VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "the `Verifier` trait" },
  { "api": "ecdh::EphemeralSecret::generate", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "`ecdh` feature (not default; ecdh.rs:1-40)" },
  { "api": "ecdh::EphemeralSecret().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }] },
  { "api": "ecdh::diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "re-export of `elliptic_curve::ecdh::diffie_hellman`" },
  { "api": "SecretKey::generate", "operation": "keygen", "note": "P-384; ECDSA or ECDH is decided by what the key becomes" },
  { "api": "PublicKey::from_sec1_bytes", "operation": "key-import", "note": "P-384; ECDSA or ECDH is decided by its use" },
  { "api": "ecdsa::SigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "p384 0.13 name (`random(&mut rng)`); 0.14 adds the `Generate` trait. Not verified against 0.13 source" },
  { "api": "ecdh::EphemeralSecret::random", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "p384 0.13 name. Not verified against 0.13 source" }
];

/**
 * p384: NIST P-384 ECDSA and ECDH. The crate fixes the curve; the module (ecdsa or ecdh) fixes the use.
 *
 * ```ts
 * const crates = [...p384().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function p384() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "p384", ecosystem: "crates", modules: ["p384"], modeledFor: "0.13.x, 0.14.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default p384;
