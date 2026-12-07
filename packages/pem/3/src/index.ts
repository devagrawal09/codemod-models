import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const RSA: Asset = { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" };
const EC: Asset = { family: "unknown", algorithm: "EC private key", key_bits: null, function: "other" };
const PRIVATE: Asset = { family: "unknown", algorithm: "PEM private key", key_bits: null, function: "other" };
const PUBLIC: Asset = { family: "unknown", algorithm: "PEM public key", key_bits: null, function: "other" };
const CERT: Asset = { family: "unknown", algorithm: "X.509 certificate", key_bits: null, function: "other" };
const SSH: Asset = { family: "unknown", algorithm: "OpenSSH private key", key_bits: null, function: "other" };

/**
 * The crate's crypto facts for the Rust pass. `parse` / `parse_many` decode any PEM. A key or
 * certificate tag in the same statement marks which; otherwise the tag is data. `encode` only
 * frames bytes the caller already has.
 */
const RUST: RustCrate = {
  crate: "pem",
  kind: "pki",
  note: "pem: parse decodes PEM framing. A key tag (PRIVATE KEY, RSA PRIVATE KEY, EC PRIVATE KEY) is key material; a CERTIFICATE tag is a certificate; any other tag is not a key. The bytes carry the algorithm. encode does not",
  notPublicKey: "(?:^|::)(?:encode|encode_config|Pem::new|PemError|LineEnding|EncodeConfig)$",
  exports: ["parse", "parse_many", "encode", "encode_config", "Pem"],
  constants: [
    { pattern: "RSA PRIVATE KEY", asset: RSA, note: "RFC 7468 / OpenSSL RSA private key. The modulus is in the bytes (pem 3.0.5 src/lib.rs:404)" },
    { pattern: "EC PRIVATE KEY", asset: EC, note: "SEC1 EC private key. The curve is in the bytes; the label does not say whether the key is used for signatures or key agreement" },
    { pattern: "OPENSSH PRIVATE KEY", asset: SSH, note: "OpenSSH private key. The key type is in the blob" },
    { pattern: "PRIVATE KEY", asset: PRIVATE, note: "PKCS#8 or another private-key label. The algorithm is in the bytes. Not a certificate" },
    { pattern: "PUBLIC KEY", asset: PUBLIC, note: "SubjectPublicKeyInfo or a labeled public key. The algorithm is in the bytes" },
    { pattern: "CERTIFICATE", asset: CERT, note: "X.509 certificate (or a label that contains CERTIFICATE). The certificate's key is data" },
  ],
};

/** The crate's calls. The Rust pass classifies `parse` as key-import from the name; this list is the record. */
const CRYPTO: CryptoOp[] = [
  { api: "parse", operation: "key-import", function: "other", algorithm: [{ fromKey: true }], key: 0, note: "decodes one PEM block (src/lib.rs:404). A key tag is key material; a CERTIFICATE tag is a certificate; another tag is not a key. The bytes decide the algorithm" },
  { api: "parse_many", operation: "key-import", function: "other", algorithm: [{ fromKey: true }], key: 0, note: "decodes every PEM block (src/lib.rs:479). Same tag rule as parse" },
  { api: "encode", operation: "other", scope: "symmetric", note: "frames caller-supplied bytes. Not a cryptographic operation (src/lib.rs:495)" },
  { api: "encode_config", operation: "other", scope: "symmetric", note: "encode with configurable line ending and wrap width (src/lib.rs:241-260,509)" },
];

/**
 * pem 3: PEM framing. `parse` and `parse_many` are key or certificate material only when the tag
 * says so. The algorithm is in the bytes.
 *
 * ```ts
 * const crates = [...pem().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function pem() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "pem", ecosystem: "crates", modules: ["pem"], modeledFor: "3.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default pem;
