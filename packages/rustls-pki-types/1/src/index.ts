import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** rustls-pki-types 1.16: PemObject iterators filter and PEM-decode CERTIFICATE
 * sections (pem.rs and CertificateDer's PemObjectFilter in lib.rs).
 * CertificateDer contains bytes; this does not validate the DER structure or trust chain.
 */
export const certificatePemIterators: readonly CryptoOp[] = ["pem_slice_iter", "pem_reader_iter"].map((method) => ({
  api: `CertificateDer::${method}`,
  operation: "cert-parse",
  protocol: "X.509",
  note: "Decodes PEM CERTIFICATE sections to DER bytes; does not validate a certificate or establish its algorithm.",
}));

export function rustlsPkiTypes() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "rustls-pki-types", ecosystem: "crates", modules: ["rustls_pki_types"], modeledFor: "1.x" },
      rust: {
        crate: "rustls_pki_types",
        kind: "pki",
        note: "Decodes PEM certificate blocks to DER bytes",
        notPublicKey: `^(?!(?:::)?rustls_pki_types::(?:${certificatePemIterators.map(({ api }) => api).join("|")})$).`,
      },
      crypto: [...certificatePemIterators],
    }],
  };
}

export default rustlsPkiTypes;
