import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/**
 * Curve is a type parameter (`P256` / `P384`) or a `Curve::` variant next to the call.
 * The library does not pick one: default is absent. Every public-key algorithm here is
 * quantum-vulnerable (not ML-KEM / ML-DSA / SLH-DSA / FN-DSA). Hash, HMAC, HKDF and AEAD
 * are symmetric and listed in `notPublicKey`, so the Rust pass does not emit them as
 * public-key uses.
 */
const ECDSA = (curve: "P-256" | "P-384" | null): Asset =>
  curve
    ? { family: "ECDSA", algorithm: `ECDSA ${curve} with ${curve === "P-256" ? "SHA-256" : "SHA-384"}`, parameters: curve, key_bits: curve === "P-256" ? 256 : 384, function: "signature" }
    : { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" };
const ECDH = (curve: "P-256" | "P-384" | null): Asset =>
  curve
    ? { family: "ECDH", algorithm: `ECDH ${curve}`, parameters: curve, key_bits: curve === "P-256" ? 256 : 384, function: "key_exchange" }
    : { family: "ECDH", algorithm: "ECDH", key_bits: null, function: "key_exchange" };
const EC = (curve: "P-256" | "P-384" | null): Asset =>
  curve
    ? { family: "EC", algorithm: `EC ${curve}`, parameters: curve, key_bits: curve === "P-256" ? 256 : 384 }
    : { family: "EC", algorithm: "EC", key_bits: null };
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const ECDSA_P256 = ECDSA("P-256");
const ECDSA_P384 = ECDSA("P-384");
const ECDH_P256 = ECDH("P-256");
const ECDH_P384 = ECDH("P-384");

/** Non-crypto modules, plus hash / HMAC / HKDF / AEAD. Matched on the call path only. */
const NOT_PUBLIC_KEY = "(?:^|::)(?:button|clock|debug|fingerprint|gpio|led|platform|rng|rpc|scheduling|serial|store|sync|timer|uart|usb|vendor|internal|applet|transfer|hash|cbc|ccm|gcm|aead)(?:::|$)|(?:^|::)(?:Sha256|Sha384|HmacSha256|HmacSha384|Aes128Ccm|Aes256Cbc|Aes256Gcm|SoftwareSha256|SoftwareSha384|SoftwareHmacSha256|SoftwareHmacSha384|SoftwareAes128Ccm|SoftwareAes256Cbc|SoftwareAes256Gcm)(?:::|$)";

/**
 * Shared classifiers. The Rust pass matches these on `path + statement`, first hit wins.
 * P-384 is before P-256 so a statement that names both does not take the shorter name.
 * `::ec::` does not match `::ecdsa::` or `::ecdh::`.
 */
const CONSTANTS: RustCrate["constants"] = [
  { pattern: "(?:^|::)ecdsa::[\\s\\S]*\\bP384\\b|\\b(?:Software)?P384Ecdsa\\b|\\becdsa_(?:sign|verify)\\b[\\s\\S]*\\bP384\\b|\\bP384\\b[\\s\\S]*\\becdsa_(?:sign|verify)\\b", asset: ECDSA_P384, note: "P-384, SHA-384 (wasefire 0.8.1 ecdsa.rs:171-173 InternalCurve). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecdsa::[\\s\\S]*\\bP256\\b|\\b(?:Software)?P256Ecdsa\\b|\\becdsa_(?:sign|verify)\\b[\\s\\S]*\\bP256\\b|\\bP256\\b[\\s\\S]*\\becdsa_(?:sign|verify)\\b", asset: ECDSA_P256, note: "P-256, SHA-256 (ecdsa.rs:166-168). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecdsa::|\\becdsa_(?:sign|verify)\\b", asset: ECDSA(null), note: "ECDSA; the curve (P256 or P384) is a type parameter or Curve variant not named next to the call. curve default: absent. quantum-vulnerable" },
  { pattern: "(?:^|::)ecdh::[\\s\\S]*\\bP384\\b|\\b(?:Software)?P384Ecdh\\b", asset: ECDH_P384, note: "P-384 (ecdh.rs:171-173). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecdh::[\\s\\S]*\\bP256\\b|\\b(?:Software)?P256Ecdh\\b", asset: ECDH_P256, note: "P-256 (ecdh.rs:166-168). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecdh::", asset: ECDH(null), note: "ECDH; the curve is a type parameter not named next to the call. curve default: absent. quantum-vulnerable" },
  { pattern: "(?:^|::)ed25519::|\\b(?:Software)?Ed25519\\b", asset: ED25519, note: "the module is only Ed25519 (ed25519.rs:15-52). algorithm default: Ed25519. quantum-vulnerable" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdsa[\\s\\S]*\\bP384\\b|(?:^|::)ec::[\\s\\S]*\\bP384\\b[\\s\\S]*\\bEcdsa\\b", asset: ECDSA_P384, note: "ec::Ecdsa*::<P384> (ec.rs:277-307, HASH Sha384). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdsa[\\s\\S]*\\bP256\\b|(?:^|::)ec::[\\s\\S]*\\bP256\\b[\\s\\S]*\\bEcdsa\\b", asset: ECDSA_P256, note: "ec::Ecdsa*::<P256> (ec.rs:294-299, HASH Sha256). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdh[\\s\\S]*\\bP384\\b|(?:^|::)ec::[\\s\\S]*\\bP384\\b[\\s\\S]*\\bEcdh\\b", asset: ECDH_P384, note: "ec::Ecdh*::<P384>. quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdh[\\s\\S]*\\bP256\\b|(?:^|::)ec::[\\s\\S]*\\bP256\\b[\\s\\S]*\\bEcdh\\b", asset: ECDH_P256, note: "ec::Ecdh*::<P256>. quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdsa\\b", asset: ECDSA(null), note: "ec::Ecdsa*; curve type parameter not named next to the call. curve default: absent. quantum-vulnerable" },
  { pattern: "(?:^|::)ec::[\\s\\S]*\\bEcdh\\b", asset: ECDH(null), note: "ec::Ecdh*; curve type parameter not named next to the call. curve default: absent. quantum-vulnerable" },
  { pattern: "\\b(?:point_mul|base_point_mul)\\b[\\s\\S]*\\bP384\\b|\\bP384\\b[\\s\\S]*\\b(?:point_mul|base_point_mul)\\b", asset: ECDH_P384, note: "board ecc point multiplication on P-384 (ecc.rs:32-38). quantum-vulnerable. curve default: absent" },
  { pattern: "\\b(?:point_mul|base_point_mul)\\b[\\s\\S]*\\bP256\\b|\\bP256\\b[\\s\\S]*\\b(?:point_mul|base_point_mul)\\b", asset: ECDH_P256, note: "board ecc point multiplication on P-256 (ecc.rs:32-38). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecc::[\\s\\S]*\\bP384\\b|\\bSoftwareP384\\b", asset: EC("P-384"), note: "board ecc on P-384 (crypto.rs:96-97, 336). ECDSA or scalar multiplication is the method. quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecc::[\\s\\S]*\\bP256\\b|\\bSoftwareP256\\b", asset: EC("P-256"), note: "board ecc on P-256 (crypto.rs:84-85, 324). quantum-vulnerable. curve default: absent" },
  { pattern: "(?:^|::)ecc::", asset: EC(null), note: "board ecc; the curve is the Api type parameter (U32 / U48), not named next to the call. curve default: absent. quantum-vulnerable" },
];

const crateFacts = (crate: string, note: string): RustCrate => ({
  crate,
  kind: "multi",
  note,
  notPublicKey: NOT_PUBLIC_KEY,
  constants: CONSTANTS,
});

/** High-level applet API: all paths are relative to the `wasefire::crypto` module. */
const WASEFIRE_CRYPTO: CryptoOp[] = [
  { api: "ecdsa::Private::<P256>::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ECDSA_P256 }], note: "ecdsa.rs:80-84. No argument picks the curve: default absent. OpenSK writes Private::generate() and keeps P256 on the wrapper type, which this statement does not name" },
  { api: "ecdsa::Private::<P384>::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ECDSA_P384 }], note: "ecdsa.rs:47, 171-173. curve default: absent" },
  { api: "ecdsa::Private::sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], payload: 0, note: "ecdsa.rs:90-96 hashes with C::HASH (Sha256 for P256, Sha384 for P384) then sign_prehash. quantum-vulnerable. Not a signature::Signer method" },
  { api: "ecdsa::Private::sign_prehash", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], payload: 0, note: "ecdsa.rs:99-105. Digest length is C::SIZE (32 or 48); the hash was applied by the caller" },
  { api: "ecdsa::Public::verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }], payload: 0, note: "ecdsa.rs:109-113" },
  { api: "ecdsa::Public::verify_prehash", operation: "verify", function: "signature", algorithm: [{ fromKey: true }], payload: 0 },
  { api: "ecdsa::Private().public", operation: "key-export", function: "signature", algorithm: [{ fromKey: true }], note: "ecdsa.rs:86-88" },
  { api: "ecdsa::Private().export", operation: "key-export", function: "signature", algorithm: [{ fromKey: true }], note: "wrapped private key, not necessarily the scalar (ecdsa.rs:107-114)" },
  { api: "ecdsa::Private::import", operation: "key-import", function: "signature", algorithm: [{ fromKey: true }], key: 0, note: "ecdsa.rs:117-124" },
  { api: "ecdsa::Public::import", operation: "key-import", function: "signature", algorithm: [{ fromKey: true }], note: "ecdsa.rs:132-139. affine x, y of C::SIZE" },
  { api: "ecdsa::Public().export", operation: "key-export", function: "signature", algorithm: [{ fromKey: true }] },
  { api: "ecdh::Private::<P256>::generate", operation: "keygen", function: "key_exchange", algorithm: [{ fixed: ECDH_P256 }], note: "ecdh.rs:81-85. curve default: absent" },
  { api: "ecdh::Private::<P384>::generate", operation: "keygen", function: "key_exchange", algorithm: [{ fixed: ECDH_P384 }], note: "curve default: absent" },
  { api: "ecdh::Shared::new", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "computes the shared secret (ecdh.rs:125-130)" },
  { api: "ecdh::Public::import", operation: "key-import", function: "key_exchange", algorithm: [{ fromKey: true }], note: "ecdh.rs:115-121" },
  { api: "ecdh::Private().public", operation: "key-export", function: "key_exchange", algorithm: [{ fromKey: true }], note: "Derives the matching public key, on the private key's curve." },
  { api: "ecdh::Public().export", operation: "key-export", function: "key_exchange", algorithm: [{ fromKey: true }], note: "Writes public coordinates into the supplied buffers." },
  { api: "ecdh::Shared().export", operation: "key-export", function: "key_exchange", algorithm: [{ fromKey: true }], note: "exports the x coordinate of an existing shared point (ecdh.rs:133-136)" },
  { api: "ed25519::Private::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ED25519 }], note: "ed25519.rs:47-52. algorithm default: Ed25519 (the module has no other). quantum-vulnerable" },
  { api: "ed25519::Private::sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED25519 }], payload: 0, note: "ed25519.rs:62-64. Signs the message, no caller hash" },
  { api: "ed25519::Public::verify", operation: "verify", function: "signature", algorithm: [{ fixed: ED25519 }], payload: 0, note: "ed25519.rs:89-91" },
  { api: "ed25519::Private().sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED25519 }], payload: 0 },
  { api: "ed25519::Public().verify", operation: "verify", function: "signature", algorithm: [{ fixed: ED25519 }], payload: 0 },
  { api: "ed25519::Private().public", operation: "key-export", function: "signature", algorithm: [{ fixed: ED25519 }], note: "Derives the corresponding Ed25519 public key." },
  { api: "ed25519::Private().export", operation: "key-export", function: "signature", algorithm: [{ fixed: ED25519 }], note: "May return a wrapped private key, not necessarily the scalar." },
  { api: "ed25519::Public().export", operation: "key-export", function: "signature", algorithm: [{ fixed: ED25519 }], note: "Writes the encoded public key to the destination array." },
  { api: "ed25519::Private::import", operation: "key-import", function: "signature", algorithm: [{ fixed: ED25519 }], key: 0 },
  { api: "ed25519::Public::import", operation: "key-import", function: "signature", algorithm: [{ fixed: ED25519 }] },
  { api: "ec::EcdsaPrivate::random", operation: "keygen", function: "signature", algorithm: [{ fromKey: true }], note: "ec.rs:36-40, api-rng feature. curve is the type parameter. curve default: absent" },
  { api: "ec::EcdsaPrivate::sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], payload: 0, note: "ec.rs:58-61 hashes with Curve::H" },
  { api: "ec::EcdsaPublic::verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }], payload: 0 },
  { api: "ec::EcdhPrivate::diffie_hellman", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "ec.rs:178-180. Reached when the receiver resolves (diffie_hellman is a METHOD_OP name)" },
  { api: "hash::Digest::new", operation: "other", note: "hash.rs:39-47. Algorithm is required (Sha256 or Sha384, applet-api hash::Algorithm). algorithm default: absent. symmetric, notPublicKey" },
  { api: "hash::sha256", operation: "other", note: "hash.rs:155-159. This function's algorithm default: SHA-256. symmetric, notPublicKey" },
  { api: "hash::Hmac::new", operation: "other", note: "hash.rs:100-112. Algorithm is required. algorithm default: absent. symmetric, notPublicKey" },
  { api: "hash::hmac_sha256", operation: "other", note: "hash.rs:163-167. This function's algorithm default: HMAC-SHA-256. symmetric, notPublicKey" },
  { api: "hash::hkdf", operation: "other", note: "hash.rs:171-177. Algorithm is required. algorithm default: absent. symmetric, notPublicKey" },
  { api: "cbc::encrypt", operation: "encrypt", note: "cbc.rs:15-34. AES-256-CBC only (32-byte key, 16-byte IV). algorithm default: AES-256-CBC. symmetric, notPublicKey" },
  { api: "cbc::decrypt", operation: "decrypt", note: "cbc.rs:37-45. algorithm default: AES-256-CBC. symmetric, notPublicKey" },
  { api: "ccm::encrypt", operation: "encrypt", note: "ccm.rs:15-41. AES-CCM as Bluetooth: 16-byte key, 8-byte nonce, 4-byte tag. algorithm default: AES-128-CCM. symmetric, notPublicKey" },
  { api: "gcm::encrypt", operation: "encrypt", note: "gcm.rs:15-69. AES-256-GCM, 32-byte key, 12-byte IV. Tag length is tag_length() at runtime (default: absent). symmetric, notPublicKey" },
];

/** Low-level syscall API. wasefire calls this; it does not `pub use` it. */
const APPLET_CRYPTO: CryptoOp[] = [
  { api: "crypto::ecdsa::generate", operation: "keygen", function: "signature", algorithm: [{ fromKey: true }], note: "free function; curve is Params.curve (Curve::P256 = 0, Curve::P384 = 1, docs.rs applet-api 0.9.0). curve default: absent. sign is prehash" },
  { api: "crypto::ecdsa::sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], note: "pre-hashed message (docs: Signs a pre-hashed message). quantum-vulnerable" },
  { api: "crypto::ecdsa::verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }] },
  { api: "crypto::ecdsa::import", operation: "key-import", function: "signature", algorithm: [{ fromKey: true }], note: "imports a public key" },
  { api: "crypto::ecdsa::unwrap", operation: "key-import", function: "signature", algorithm: [{ fromKey: true }], note: "unwraps a wrapped private key" },
  { api: "crypto::ecdh::generate", operation: "keygen", function: "key_exchange", algorithm: [{ fromKey: true }], note: "curve default: absent" },
  { api: "crypto::ecdh::shared", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "the Rust pass names this other (leaf shared is not diffie_hellman)" },
  { api: "crypto::ed25519::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ED25519 }], note: "algorithm default: Ed25519. quantum-vulnerable" },
  { api: "crypto::ed25519::sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED25519 }] },
  { api: "crypto::ed25519::verify", operation: "verify", function: "signature", algorithm: [{ fixed: ED25519 }] },
  { api: "crypto::ec::ecdsa_sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], note: "curve is Params.curve. curve default: absent" },
  { api: "crypto::ec::ecdsa_verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }] },
  { api: "crypto::ec::point_mul", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "the Rust pass names this other" },
  { api: "crypto::hash::initialize", operation: "other", note: "Algorithm::Sha256 or Sha384 required (wasm.rs:31-37 digest lengths 32 and 48). algorithm default: absent. symmetric, notPublicKey" },
  { api: "crypto::cbc::encrypt", operation: "encrypt", note: "AES-256-CBC. algorithm default: AES-256-CBC. symmetric, notPublicKey" },
  { api: "crypto::ccm::encrypt", operation: "encrypt", note: "AES-128-CCM. algorithm default: AES-128-CCM. symmetric, notPublicKey" },
  { api: "crypto::gcm::encrypt", operation: "encrypt", note: "AES-256-GCM. tag length is not fixed here. symmetric, notPublicKey" },
];

/** Board trait API. Features are off by default (0 of 65); a call exists only when the feature is on. */
const BOARD_CRYPTO: CryptoOp[] = [
  { api: "crypto::P256Ecdsa::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ECDSA_P256 }], note: "crypto.rs:91-93 type P256Ecdsa: ecdsa::Api<32>. software impl pairs it with SHA-256 (crypto.rs:332). curve default: absent (the alias is the caller's choice). quantum-vulnerable" },
  { api: "crypto::P384Ecdsa::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ECDSA_P384 }], note: "crypto.rs:103-105, 344. SHA-384 in the software impl" },
  { api: "crypto::ecdsa::Api::sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], note: "ecdsa.rs:53-59. Prehash of length N. quantum-vulnerable" },
  { api: "crypto::ecdsa::Api::verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }], note: "ecdsa.rs:60" },
  { api: "crypto::P256Ecdh::generate", operation: "keygen", function: "key_exchange", algorithm: [{ fixed: ECDH_P256 }], note: "crypto.rs:87-89. curve default: absent" },
  { api: "crypto::P384Ecdh::generate", operation: "keygen", function: "key_exchange", algorithm: [{ fixed: ECDH_P384 }], note: "crypto.rs:99-101" },
  { api: "crypto::ecdh::Api::shared", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "ecdh.rs:52. The Rust pass names this other" },
  { api: "crypto::Ed25519::generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ED25519 }], note: "crypto.rs:71-73, ed25519.rs:37. algorithm default: Ed25519. quantum-vulnerable" },
  { api: "crypto::ed25519::Api::sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED25519 }], note: "ed25519.rs:43-47" },
  { api: "crypto::ecc::Api::ecdsa_sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], note: "ecc.rs:40. N is 32 (P256) or 48 (P384). curve default: absent" },
  { api: "crypto::ecc::Api::point_mul", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], note: "ecc.rs:35-38. The Rust pass names this other" },
  { api: "crypto::Aes256Cbc::encrypt", operation: "encrypt", note: "crypto.rs:63-65, 32-byte key, 16-byte block. algorithm default: AES-256-CBC. symmetric, notPublicKey. feature api-crypto-aes256-cbc, not default" },
  { api: "crypto::Aes128Ccm::encrypt", operation: "encrypt", note: "crypto.rs:59-61, key U16, iv U13, tag U4. algorithm default: AES-128-CCM. symmetric, notPublicKey" },
  { api: "crypto::Aes256Gcm::encrypt", operation: "encrypt", note: "crypto.rs:67-69, key U32, iv U12. Tag is the trait's associated type (aead.rs:44), not fixed by the alias. symmetric, notPublicKey" },
  { api: "crypto::Sha256::update", operation: "other", note: "crypto.rs:107-109. algorithm default: SHA-256. symmetric, notPublicKey" },
  { api: "crypto::HmacSha256::update", operation: "other", note: "crypto.rs:75-77. algorithm default: HMAC-SHA-256. symmetric, notPublicKey" },
];

/**
 * wasefire 0.8: the applet crypto facade OpenSK calls (`wasefire::crypto::ecdsa`), and the two
 * crates that facade calls (`wasefire_applet_api` 0.9, `wasefire_board_api` 0.10). wasefire does
 * not `pub use` them.
 *
 * ```ts
 * const crates = [...wasefire().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function wasefire() {
  return {
    /** The three crates' security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [
      {
        library: { name: "wasefire", ecosystem: "crates", modules: ["wasefire"], modeledFor: "0.8.x" },
        rust: {
          ...crateFacts("wasefire", "wasefire: ECDSA and ECDH on P-256 or P-384 (the type parameter; no library default), or Ed25519. Hash, HMAC, HKDF, CBC, CCM and GCM are not public-key"),
          returns: {
            "crypto::ed25519::Private::generate": { type: "crypto::ed25519::Private", fallible: true },
            "crypto::ed25519::Private::import": { type: "crypto::ed25519::Private", fallible: true },
            "crypto::ed25519::Private::public": { type: "crypto::ed25519::Public", fallible: true },
            "crypto::ed25519::Public::import": { type: "crypto::ed25519::Public", fallible: true },
          },
        },
        crypto: WASEFIRE_CRYPTO.map((op) => ({ ...op, api: `crypto::${op.api}` })),
      },
      {
        library: { name: "wasefire-applet-api", ecosystem: "crates", modules: ["wasefire_applet_api"], modeledFor: "0.9.x" },
        rust: crateFacts("wasefire_applet_api", "wasefire-applet-api: the syscall layer wasefire 0.8.1 calls. Same algorithms; the curve is a Curve enum argument, not a default"),
        crypto: APPLET_CRYPTO,
      },
      {
        library: { name: "wasefire-board-api", ecosystem: "crates", modules: ["wasefire_board_api"], modeledFor: "0.10.x" },
        rust: crateFacts("wasefire_board_api", "wasefire-board-api: board traits. P256Ecdsa / P384Ecdsa / P256Ecdh / P384Ecdh / Ed25519 name the algorithm; crypto features are not on by default"),
        crypto: BOARD_CRYPTO,
      },
    ],
  };
}

export default wasefire;
