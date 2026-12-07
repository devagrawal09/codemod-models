import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** Builds and parses certificates. Signing goes through a caller-supplied `signature::Signer`. */
const RUST: RustCrate = {
  "crate": "x509_cert",
  "kind": "pki",
  "note": "x509-cert: certificate and CSR types. CertificateBuilder::build signs with the caller-supplied Signer; the signer's signature_algorithm_identifier decides. new() writes a placeholder NULL OID that finalize overwrites. No default algorithm",
  "notPublicKey": "(^|::)(name|time|serial_number|ext|attr|anchor)(::|$)"
};

const CRYPTO: CryptoOp[] = [
  { "api": "CertificateBuilder::new", "operation": "other", "protocol": "X.509", "note": "placeholder signature algorithm is a NULL OID (src/builder.rs:173-182). The signer overwrites it in finalize (builder.rs:371-374)" },
  { "api": "CertificateBuilder().build", "operation": "sign", "function": "signature", "protocol": "X.509", "algorithm": [{ "fromKey": true }], "key": 0, "note": "S: signature::Signer (src/builder.rs:289-300). The crate does not implement or select the signature algorithm." },
  { "api": "CertificateBuilder().build_with_rng", "operation": "sign", "function": "signature", "protocol": "X.509", "algorithm": [{ "fromKey": true }], "key": 0, "note": "RandomizedSigner is argument 0; the RNG is argument 1 (src/builder.rs:344-356)" },
  { "api": "request::RequestBuilder().build", "operation": "sign", "function": "signature", "protocol": "X.509", "algorithm": [{ "fromKey": true }], "key": 0, "note": "the Builder trait signs after finalizing the CSR bytes; assemble takes the signer's algorithm (src/builder.rs:289-300; src/request/builder.rs:103-134)" },
  { "api": "CertificateInner::load_pem_chain", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "note": "pem feature (src/certificate.rs:380). The certificates carry their algorithms" }
];

/**
 * x509-cert 0.3: X.509 certificate and CSR builder and parser. The caller supplies the signer; this crate
 * picks no algorithm. `new()` writes a placeholder OID that the signer replaces.
 *
 * ```ts
 * const crates = [...x509Cert().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function x509Cert() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "x509-cert", ecosystem: "crates", modules: ["x509_cert"], modeledFor: "0.3.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default x509Cert;
