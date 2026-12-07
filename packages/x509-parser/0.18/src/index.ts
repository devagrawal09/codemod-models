import type { AssetTable, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** What `verify_signature` accepts (the `verify` / `verify-aws` features, `src/verify.rs:25-95`): the certificate's own signature OID and the signer's key decide. */
const VERIFIABLE: AssetTable = {
  "sha1WithRSAEncryption": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-1", "key_bits": null, "function": "signature" },
  "sha256WithRSAEncryption": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256", "key_bits": null, "function": "signature" },
  "sha384WithRSAEncryption": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-384", "key_bits": null, "function": "signature" },
  "sha512WithRSAEncryption": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-512", "key_bits": null, "function": "signature" },
  "RSASSA-PSS": { "family": "RSA", "algorithm": "RSASSA-PSS", "key_bits": null, "function": "signature" },
  "ecdsa-with-SHA256": { "family": "ECDSA", "algorithm": "ECDSA with SHA-256 (P-256 or P-384)", "key_bits": null, "function": "signature" },
  "ecdsa-with-SHA384": { "family": "ECDSA", "algorithm": "ECDSA with SHA-384 (P-256 or P-384)", "key_bits": null, "function": "signature" },
  "Ed25519": { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" }
};

/**
 * The crate's crypto facts for the Rust pass. x509-parser parses certificates, CRLs and CSRs (DER and PEM) and, with
 * the `verify` (ring) or `verify-aws` (aws-lc-rs) feature, checks one signature. The certificates carry the
 * algorithms; the parsing and utility modules are not a public-key operation.
 */
const RUST: RustCrate = {
  "crate": "x509_parser",
  "kind": "pki",
  "note": "x509-parser: certificates, CRLs and CSRs carry their key and signature algorithms; verify_signature checks RSA PKCS#1 v1.5 / PSS, ECDSA P-256 / P-384 and Ed25519 signatures only",
  "notPublicKey": "(^|::)(asn1_rs|der_parser|nom|oid_registry|num_bigint|time|error|objects|utils|visitor|extensions|ASN1Time|X509Error|X509Name|GeneralName|ParsedExtension|X509Version|Validity)(::|$)",
  "exports": [
    "parse_x509_certificate", "parse_x509_pem", "X509Certificate", "FromDer", "CertificateRevocationList",
    "prelude::parse_x509_certificate", "prelude::parse_x509_pem", "prelude::X509Certificate", "prelude::FromDer", "prelude::CertificateRevocationList",
    "pem::parse_x509_pem", "certificate::X509Certificate"
  ]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "parse_x509_certificate", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0, "note": "DER (lib.rs:187); also parse_x509_der (207)" },
  { "api": "certificate::X509Certificate::from_der", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0, "note": "asn1_rs::FromDer (certificate.rs:162; prelude re-exports FromDer)" },
  { "api": "pem::parse_x509_pem", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0, "note": "PEM to DER (pem.rs:90); then Pem().parse_x509" },
  { "api": "parse_x509_crl", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0, "note": "lib.rs:197" },
  { "api": "certification_request::X509CertificationRequest::from_der", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "certificate::X509Certificate().public_key", "operation": "key-export", "algorithm": [{ "fromKey": true }], "note": "SubjectPublicKeyInfo (certificate.rs:333)" },
  { "api": "certificate::X509Certificate().verify_signature", "operation": "cert-verify", "function": "signature", "algorithm": [{ "from": 0, "names": VERIFIABLE }, { "fromKey": true }], "key": 0, "note": "`verify` / `verify-aws` feature (not default). Checks this one signature with the issuer's key (None = self-signed); no chain, validity or name checks (certificate.rs:85-108). Supported: verify.rs:37-58" },
  { "api": "revocation_list::CertificateRevocationList().verify_signature", "operation": "cert-verify", "function": "signature", "algorithm": [{ "fromKey": true }], "key": 0, "note": "revocation_list.rs:119" },
  { "api": "verify::verify_signature", "operation": "verify", "function": "signature", "algorithm": [{ "fromKey": true }], "key": 0, "note": "verify.rs:25" }
];

/**
 * x509-parser: X.509 certificate, CRL and CSR parsing, with an optional single-signature check. The certificates
 * carry the algorithms.
 *
 * ```ts
 * const crates = [...x509Parser().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function x509Parser() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "x509-parser", ecosystem: "crates", modules: ["x509_parser"], modeledFor: "0.18.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default x509Parser;
