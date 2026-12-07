import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";
import { certificatePemIterators } from "@codemod-models/rustls-pki-types-1";

/** TLS builder methods and the key-exchange group constants a provider is built from. */
const RUST: RustCrate = {
  "crate": "rustls",
  "kind": "tls",
  "note": "rustls TLS: the key exchange and certificate signature algorithms are negotiated with the peer. Default provider (default features) is aws-lc-rs: groups X25519MLKEM768, SECP384R1, X25519, SECP256R1 in that order; with only the `ring` feature the provider offers SECP384R1, X25519, SECP256R1 (no post-quantum group; ring::default_provider is deprecated since 0.23.48)",
  // A provider factory doesn't install anything; assertion() constructs a status
  // marker without checking a signature. From only wraps already-encoded DER bytes.
  notPublicKey: "^(?:::)?rustls::(?:crypto::(?:aws_lc_rs|ring)::default_provider|client::danger::(?:ServerCertVerified|HandshakeSignatureValid)::assertion|server::danger::ClientCertVerified::assertion|pki_types::PrivatePkcs8KeyDer::from)$",
  returns: {
    "crypto::aws_lc_rs::default_provider": { type: "crypto::CryptoProvider" },
    "crypto::ring::default_provider": { type: "crypto::CryptoProvider" },
  },
  tlsGroupFields: { "crypto::CryptoProvider": "kx_groups" },
  "constants": [
    {
      "pattern": "X25519MLKEM768",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "X25519MLKEM768",
        "parameters": "X25519+ML-KEM-768",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "hybrid post-quantum group; first in the aws-lc-rs provider's DEFAULT_KX_GROUPS (crypto/aws_lc_rs/mod.rs:254-259); not offered by the ring provider"
    },
    {
      "pattern": "SECP256R1MLKEM768",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "SecP256r1MLKEM768",
        "parameters": "P-256+ML-KEM-768",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "aws-lc-rs provider; in ALL_KX_GROUPS, not in the defaults"
    },
    {
      "pattern": "\\bMLKEM1024\\b",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-1024",
        "parameters": "ML-KEM-1024",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "aws-lc-rs provider; not in the defaults"
    },
    {
      "pattern": "\\bMLKEM768\\b",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-768",
        "parameters": "ML-KEM-768",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "aws-lc-rs provider; not in the defaults (only offered in hybrid with X25519)"
    },
    {
      "pattern": "\\bSECP384R1\\b",
      "asset": {
        "family": "ECDH",
        "algorithm": "ECDH P-384",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "\\bSECP256R1\\b",
      "asset": {
        "family": "ECDH",
        "algorithm": "ECDH P-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "\\bX25519\\b",
      "asset": {
        "family": "X25519",
        "algorithm": "X25519",
        "parameters": "X25519",
        "key_bits": 256,
        "function": "key_exchange"
      }
    }
  ],
  "tlsMethods": [
    "with_root_certificates",
    "with_webpki_verifier",
    "with_custom_certificate_verifier",
    "with_client_cert_verifier",
    "with_client_auth_cert",
    "with_no_client_auth",
    "with_single_cert",
    "with_single_cert_with_ocsp",
    "with_cert_resolver",
    "with_client_cert_resolver",
    "with_protocol_versions",
    "with_safe_default_protocol_versions",
    "set_certificate_verifier",
    "add_parsable_certificates",
    "dangerous",
    "with_ech",
    "allow_unauthenticated",
    "allow_unknown_revocation_status",
    "with_crls",
    "install_default"
  ]
};

// The traits also allow custom implementations (including assertion-only
// callbacks). Model verification only on the concrete WebPKI receivers.
const WEBPKI_VERIFIERS: CryptoOp[] = [
  ["client::WebPkiServerVerifier", "verify_server_cert"],
  ["server::WebPkiClientVerifier", "verify_client_cert"],
].flatMap(([receiver, verifyCert]): CryptoOp[] => [
  ...["builder", "builder_with_provider"].map((method): CryptoOp => ({
    api: `${receiver}::${method}`, operation: "tls-config", function: "signature", protocol: "TLS",
    note: "Supplies trusted roots and the provider's signature verification algorithms to the verifier builder; does not verify a certificate.",
  })),
  ...[`${receiver}().${verifyCert}`, `${receiver}::${verifyCert}`].map((api): CryptoOp => ({
    api, operation: "cert-verify", function: "signature", protocol: "TLS",
    note: "Validates the peer's X.509 certification path. The chain and provider determine the signature algorithms.",
  })),
  ...["verify_tls12_signature", "verify_tls13_signature"].map((method): CryptoOp => ({
    api: `${receiver}().${method}`, operation: "verify", function: "signature", protocol: "TLS",
    note: "The peer certificate and negotiated signature scheme determine the handshake signature algorithm.",
  })),
]);

const CRYPTO: CryptoOp[] = [
  ...WEBPKI_VERIFIERS,
  ...certificatePemIterators.map((fact) => ({ ...fact, api: `pki_types::${fact.api}` })),
  {
    api: "crypto::aws_lc_rs::sign::any_supported_type",
    operation: "key-import",
    function: "signature",
    note: "Loads a signing key with the AWS-LC provider. The input DER determines the key type; this call does not sign.",
  },
  ...["from_pem_slice", "from_pem_file", "from_pem_reader", "pem_file_iter"]
    .map((method): CryptoOp => ({
      api: `pki_types::CertificateDer::${method}`,
      operation: "cert-parse",
      protocol: "X.509",
      note: "Decodes typed CERTIFICATE PEM sections to DER (lazily for iterator APIs); does not validate the certificate or identify its algorithms.",
    })),
  {
    api: "pki_types::PrivateKeyDer::from_pem_slice",
    operation: "key-import",
    function: "other",
    note: "Imports private-key material carried in PEM; neither the algorithm nor key size is fixed by the call.",
  },
];

/**
 * rustls: TLS. Which builder calls set what a connection accepts; the key exchange and certificate algorithms are negotiated.
 *
 * ```ts
 * const crates = [...rustls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "rustls", ecosystem: "crates", modules: ["rustls"], modeledFor: "0.23.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default rustls;
