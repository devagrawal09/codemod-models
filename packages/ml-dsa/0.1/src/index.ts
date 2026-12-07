import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const MLDSA = (parameters: string | null): Asset => ({ "family": "ML-DSA", "algorithm": parameters ?? "ML-DSA", ...(parameters ? { "parameters": parameters } : {}), "key_bits": null, "function": "signature" });
const MLDSA44 = MLDSA("ML-DSA-44");
const MLDSA65 = MLDSA("ML-DSA-65");
const MLDSA87 = MLDSA("ML-DSA-87");

/**
 * The crate's crypto facts for the Rust pass. Every path of the crate is ML-DSA (FIPS 204); the parameter set is the
 * type parameter `MlDsa44` / `MlDsa65` / `MlDsa87`, read when the call or its statement names it.
 */
const RUST: RustCrate = {
  "crate": "ml_dsa",
  "kind": "multi",
  "note": "ml-dsa (RustCrypto): ML-DSA (FIPS 204) only; the parameter set is the type parameter (MlDsa44, MlDsa65, MlDsa87)",
  "notPublicKey": "(^|::)(B32|B64|Seed|Error|SignatureEncoding|KeySizeUser|hybrid_array|EncodedSignature|EncodedVerifyingKey|ExpandedSigningKeyBytes|MlDsaParams)(::|$)",
  "constants": [
    { "pattern": "MlDsa44\\b", "asset": MLDSA44, "note": "security category 2 (lib.rs:207)" },
    { "pattern": "MlDsa65\\b", "asset": MLDSA65, "note": "security category 3, the crate's recommended set (lib.rs:222-227)" },
    { "pattern": "MlDsa87\\b", "asset": MLDSA87, "note": "security category 5 (lib.rs:245)" },
    { "pattern": ".", "asset": MLDSA(null), "note": "ML-DSA; the parameter set is a type parameter not named next to the call" }
  ],
  "traits": ["Signer", "Verifier", "MultipartSigner", "MultipartVerifier", "DigestSigner", "DigestVerifier", "RandomizedSigner"]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "SigningKey::generate", "operation": "keygen", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "Generate trait (`getrandom`, default; signing.rs:148): SigningKey::<MlDsa65>::generate()" },
  { "api": "SigningKey::from_seed", "operation": "key-import", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "32-byte seed (signing.rs:57)" },
  { "api": "SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fromKey": true }], "payload": 0, "note": "signature::Signer (signing.rs:186); empty context" },
  { "api": "SigningKey().verifying_key", "operation": "key-export", "function": "signature", "algorithm": [{ "fromKey": true }] },
  { "api": "ExpandedSigningKey().sign_deterministic", "operation": "sign", "function": "signature", "algorithm": [{ "fromKey": true }], "payload": 0, "note": "signing.rs:440; also sign_randomized (386). Not reached by the Rust pass (not METHOD_OP names)" },
  { "api": "VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fromKey": true }], "payload": 0, "note": "signature::Verifier (verifying.rs:199)" },
  { "api": "VerifyingKey().verify_with_context", "operation": "verify", "function": "signature", "algorithm": [{ "fromKey": true }], "payload": 0, "note": "verifying.rs:136. Not reached by the Rust pass" },
  { "api": "VerifyingKey::decode", "operation": "key-import", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "verifying.rs:170" },
  { "api": "MlDsa65::key_gen", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": MLDSA65 }], "note": "ml-dsa 0.0.x: KeyGen::key_gen(&mut rng) returns a KeyPair (0.0.4 lib.rs:771-801); likewise MlDsa44 / MlDsa87. Reported by the Rust pass as operation `other` (`key_gen` is not a key-generation name there)" }
];

/**
 * ml-dsa: RustCrypto's ML-DSA (FIPS 204), post-quantum signatures. The type parameter (`MlDsa44` / `MlDsa65` /
 * `MlDsa87`) is the parameter set.
 *
 * ```ts
 * const crates = [...mlDsa().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function mlDsa() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "ml-dsa", ecosystem: "crates", modules: ["ml_dsa"], modeledFor: "0.0.x, 0.1.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default mlDsa;
