import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** Traits and generic key types. No concrete curve (src/lib.rs:139-173). The only concrete curve is a test mock. */
const EC: Asset = { "family": "EC", "algorithm": "elliptic curve (the type parameter decides)", "key_bits": null };
const ECDH: Asset = { "family": "ECDH", "algorithm": "ECDH (the curve type parameter decides)", "key_bits": null, "function": "key_exchange" };

const NOTE = "no default curve or key size. SecretKey<C> and PublicKey<C> take the curve as a type parameter (src/secret_key.rs:74, src/public_key.rs:83). FieldBytesSize comes from the curve";

const RUST: RustCrate = {
  "crate": "elliptic_curve",
  "kind": "multi",
  "note": "elliptic-curve: generic curve traits, secret/public keys and ECDH. The curve type parameter decides; this crate fixes no curve",
  "notPublicKey": "(^|::)(field|ops|point|scalar|sec1|dev|ff|group)(::|$)",
  "constants": [
    { "pattern": "ecdh::|EphemeralSecret|SharedSecret|diffie_hellman", "asset": ECDH, "note": "ecdh feature (not default). src/ecdh.rs:61-71, 93-132. The curve type decides" },
    { "pattern": "SecretKey|PublicKey", "asset": EC, "note": NOTE }
  ]
};

const CRYPTO: CryptoOp[] = [
  { "api": "SecretKey::generate", "operation": "keygen", "algorithm": [{ "fixed": EC }], "note": "Generate impl; generate requires getrandom. Size is C::FieldBytesSize. No default curve (src/secret_key.rs:406-417)" },
  { "api": "SecretKey::from_bytes", "operation": "key-import", "algorithm": [{ "fixed": EC }], "note": "src/secret_key.rs:137" },
  { "api": "SecretKey::from_pem", "operation": "key-import", "algorithm": [{ "fixed": EC }], "note": "pem feature (src/secret_key.rs:252)" },
  { "api": "PublicKey::from_sec1_bytes", "operation": "key-import", "algorithm": [{ "fixed": EC }], "note": "sec1 feature (src/public_key.rs:125-132)" },
  { "api": "ecdh::EphemeralSecret::generate", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "ecdh and getrandom features (src/ecdh.rs:106-115)" },
  { "api": "ecdh::diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "src/ecdh.rs:61-71" },
  { "api": "SecretKey().diffie_hellman", "operation": "key-agreement", "function": "key_exchange", "algorithm": [{ "fixed": ECDH }], "note": "src/secret_key.rs:193-197" }
];

/**
 * elliptic-curve 0.14: generic elliptic-curve traits, keys and ECDH. No concrete curve and no default size.
 *
 * ```ts
 * const crates = [...ellipticCurve().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function ellipticCurve() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "elliptic-curve", ecosystem: "crates", modules: ["elliptic_curve"], modeledFor: "0.14.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default ellipticCurve;
