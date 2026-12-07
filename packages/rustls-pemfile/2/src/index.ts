import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const PEM_APIS: CryptoOp[] = [
  { api: "certs", operation: "cert-parse", protocol: "X.509", note: "Decodes CERTIFICATE PEM sections to CertificateDer; no certificate validation." },
  { api: "csr", operation: "cert-parse", protocol: "X.509", note: "Decodes CERTIFICATE REQUEST PEM sections to CertificateSigningRequestDer; no signature validation." },
  ...["private_key", "rsa_private_keys", "pkcs8_private_keys", "ec_private_keys", "public_keys"].map((api): CryptoOp => ({
    api, operation: "key-import", note: "Decodes a typed PEM key section to DER. No key generation, validation, or resolved algorithm.",
  })),
];

/** Only typed PEM decoders prove what material is being read. Generic item readers do not. */
const RUST: RustCrate = {
  "crate": "rustls_pemfile",
  "kind": "pki",
  "note": "rustls-pemfile decodes PEM containers, not their underlying key or signature algorithms",
  "notPublicKey": `^(?!(?:::)?rustls_pemfile::(?:${PEM_APIS.map(({ api }) => api).join("|")})$).`
};

/**
 * rustls-pemfile: decodes typed PEM certificate and key sections into DER, without verifying them.
 *
 * ```ts
 * const crates = [...rustlsPemfile().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustlsPemfile() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "rustls-pemfile",ecosystem: "crates",modules: ["rustls_pemfile"],modeledFor: "2.x"}, rust: RUST, crypto: PEM_APIS }],
  };
}

export default rustlsPemfile;
