import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const CRYPTO: CryptoOp[] = ["cert", "key"].map((method): CryptoOp => ({
  api: `listener::RustlsCertificate().${method}`,
  operation: "tls-config",
  protocol: "TLS",
  note: "Sets credential bytes for the listener; the builder does not parse or validate them.",
}));
const RUST: RustCrate = {
  crate: "poem",
  kind: "tls",
  note: "Poem Rustls listener credentials",
  notPublicKey: ".",
  returns: {
    "listener::RustlsCertificate::cert": { type: "listener::RustlsCertificate" },
    "listener::RustlsCertificate::key": { type: "listener::RustlsCertificate" },
  },
};

export function poem() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "poem", ecosystem: "crates", modules: ["poem"], modeledFor: "3.1.x" },
      rust: RUST,
      crypto: CRYPTO,
    }],
  };
}

export default poem;
