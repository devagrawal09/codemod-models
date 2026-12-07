import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** Generic ECDSA. The curve is a type parameter (`EcdsaCurve: Curve + PrimeCurve`, src/lib.rs:145-152). No curve and no key size are fixed here. */
const ECDSA: Asset = { "family": "ECDSA", "algorithm": "ECDSA (curve is the type parameter)", "key_bits": null, "function": "signature" };

const NOTE = "no default curve or key size: SigningKey<C>, VerifyingKey<C> and Signature<C> are generic. With algorithm enabled, standard Signature<C> uses C::Digest; SignatureWithOid verifies using the digest from the OID (src/verifying.rs:166-223)";

const RUST: RustCrate = {
  "crate": "ecdsa",
  "kind": "multi",
  "note": "ecdsa: generic ECDSA (RustCrypto). The curve type parameter decides the curve and the field size; this crate fixes neither",
  "notPublicKey": "(^|::)(der|dev)(::|$)",
  "constants": [
    { "pattern": "SigningKey|VerifyingKey|Signature|hazmat::", "asset": ECDSA, "note": NOTE }
  ],
  "traits": ["Signer", "Verifier", "DigestSigner", "DigestVerifier", "PrehashSigner", "PrehashVerifier", "RandomizedSigner"]
};

const CRYPTO: CryptoOp[] = [
  { "api": "SigningKey::generate", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "Generate impl (src/signing.rs:130-139), getrandom feature. The curve type decides the size" },
  { "api": "SigningKey::from_bytes", "operation": "key-import", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "src/signing.rs:84" },
  { "api": "SigningKey().to_bytes", "operation": "key-export", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "Serializes the existing signing scalar; the curve controls the width." },
  { "api": "Signature().to_der", "operation": "other", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "Encodes the existing signature, not a key. Requires the der feature." },
  { "api": "SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "Signer uses C::Digest (src/signing.rs:180-188)" },
  { "api": "VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "payload": 0, "note": "src/verifying.rs:166-173" },
  { "api": "hazmat::sign_prehashed", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": ECDSA }], "note": "caller supplies k (src/hazmat.rs:52-56). Not a default" }
];

/**
 * ecdsa 0.17: generic ECDSA. The curve is a type parameter. No default curve, hash or key size.
 *
 * ```ts
 * const crates = [...ecdsa().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function ecdsa() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "ecdsa", ecosystem: "crates", modules: ["ecdsa"], modeledFor: "0.17.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default ecdsa;
