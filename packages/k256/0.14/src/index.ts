import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const ECDSA: Asset = { "family": "ECDSA", "algorithm": "ECDSA secp256k1", "parameters": "secp256k1", "key_bits": 256, "function": "signature" };
const ECDH: Asset = { "family": "ECDH", "algorithm": "ECDH secp256k1", "parameters": "secp256k1", "key_bits": 256, "function": "key_exchange" };
const SCHNORR: Asset = { "family": "Schnorr", "algorithm": "BIP-340 Schnorr secp256k1", "parameters": "secp256k1", "key_bits": 256, "function": "signature" };
const EC: Asset = { "family": "EC", "algorithm": "EC secp256k1", "parameters": "secp256k1", "key_bits": 256 };

/**
 * The crate's crypto facts for the Rust pass. One curve, secp256k1, with three uses: `ecdsa::*` (ECDSA, SHA-256),
 * `ecdh::*` (ECDH) and `schnorr::*` (BIP-340). The `curve` kind would read `schnorr::SigningKey` as ECDSA, so this
 * model is `multi` and its constants read the call's path only (`^\S*`: the path, before the statement text).
 */
const RUST: RustCrate = {
  "crate": "k256",
  "kind": "multi",
  "note": "k256: secp256k1 for ECDSA (`ecdsa` module, SHA-256), ECDH (`ecdh`) or BIP-340 Schnorr (`schnorr`)",
  "notPublicKey": "(^|::)(hash2curve|test_vectors|U256|FieldBytes|WideBytes|Scalar|NonZeroScalar|AffinePoint|ProjectivePoint|CompressedPoint|Sec1Point|sha2|elliptic_curve)(::|$)",
  "constants": [
    { "pattern": "^\\S*::schnorr\\b", "asset": SCHNORR, "note": "BIP-340 Taproot Schnorr (`schnorr` default feature; schnorr.rs)" },
    { "pattern": "^\\S*(::ecdh\\b|EphemeralSecret|SharedSecret|diffie_hellman)", "asset": ECDH, "note": "`ecdh` feature (not default)" },
    { "pattern": "^\\S*(::ecdsa\\b|SigningKey|VerifyingKey|Signature|RecoveryId)", "asset": ECDSA, "note": "SHA-256 (ecdsa.rs:117-118)" },
    { "pattern": ".", "asset": EC, "note": "secp256k1: ECDSA, ECDH or Schnorr is decided by what the key becomes" }
  ],
  "traits": ["Signer", "Verifier", "DigestSigner", "DigestVerifier", "PrehashSigner", "PrehashVerifier", "RandomizedSigner"]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "ecdsa::SigningKey::generate", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "`Generate` trait (`getrandom` feature)" },
  { "api": "ecdsa::SigningKey::from_bytes", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }] },
  { "api": "ecdsa::SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "`Signer` (k256 ecdsa.rs:295)" },
  { "api": "ecdsa::SigningKey().sign_recoverable", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "Ethereum-style recoverable signatures. Not reached by the Rust pass (not a METHOD_OP name)" },
  { "api": "ecdsa::VerifyingKey::recover_from_digest", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "public-key recovery (ecdsa.rs:47-84)" },
  { "api": "ecdsa::VerifyingKey::from_sec1_bytes", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }] },
  { "api": "ecdsa::VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0 },
  { "api": "schnorr::SigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": SCHNORR }], "note": "schnorr/signing.rs:141" },
  { "api": "schnorr::SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": SCHNORR }], "payload": 0, "note": "`Signer` (schnorr/signing.rs)" },
  { "api": "schnorr::VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": SCHNORR }], "payload": 0 },
  { "api": "ecdh::EphemeralSecret::generate", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "`ecdh` feature (not default)" },
  { "api": "ecdh::EphemeralSecret().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }] },
  { "api": "ecdh::diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }] },
  { "api": "PublicKey::from_sec1_bytes", "operation": "key-import", "algorithm": [{ "fixed": EC }], "note": "secp256k1; ECDSA, ECDH or Schnorr by its use" },
  { "api": "ecdsa::SigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "k256 0.13 name (`random(&mut rng)`); 0.14 adds the `Generate` trait. Not verified against 0.13 source" }
];

/**
 * k256: secp256k1 ECDSA, ECDH and BIP-340 Schnorr. The crate fixes the curve; the module fixes the use.
 *
 * ```ts
 * const crates = [...k256().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function k256() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "k256", ecosystem: "crates", modules: ["k256"], modeledFor: "0.13.x, 0.14.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default k256;
