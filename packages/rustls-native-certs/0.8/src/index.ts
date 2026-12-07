import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const CRYPTO: CryptoOp[] = [
  { api: "load_native_certs", operation: "cert-parse", protocol: "X.509", note: "Loads trust certificates into CertificateDer from the platform store or configured files. Does not install them in a TLS config or verify a peer." },
];
const RUST: RustCrate = {
  crate: "rustls_native_certs",
  kind: "pki",
  note: "rustls-native-certs loads X.509 trust material",
  notPublicKey: "^(?!(?:::)?rustls_native_certs::load_native_certs$).",
};

export function rustlsNativeCerts() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "rustls-native-certs", ecosystem: "crates", modules: ["rustls_native_certs"], modeledFor: "0.8.x" },
      rust: RUST,
      crypto: CRYPTO,
    }],
  };
}

export default rustlsNativeCerts;
