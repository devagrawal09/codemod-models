import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const bridges = ["QuicClientConfig", "QuicServerConfig"].flatMap((type) =>
  ["try_from", "with_initial"].map((method) => `crypto::rustls::${type}::${method}`));
const PATHS = [...bridges, "ClientConfig::new", "ClientConfig::with_root_certificates",
  "ClientConfig::with_platform_verifier", "ServerConfig::with_single_cert", "ServerConfig::with_crypto",
  "Endpoint::set_default_client_config"];
const CRYPTO: CryptoOp[] = [...PATHS, "Endpoint().set_default_client_config"].map((api) => ({
  api, operation: "tls-config", protocol: "TLS", function: "key_exchange",
}));
const RUST: RustCrate = {
  crate: "quinn",
  kind: "tls",
  note: "Quinn QUIC crypto configuration; the provider, TLS 1.3 key exchange and certificate algorithms are not fixed by the config adapter",
  notPublicKey: `^(?!(?:::)?quinn::(?:${PATHS.join("|")})$).`,
  returns: {
    "Endpoint::client": { type: "Endpoint", fallible: true },
    "Endpoint::server": { type: "Endpoint", fallible: true },
    "Endpoint::new": { type: "Endpoint", fallible: true },
  },
};

export function quinn() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "quinn", ecosystem: "crates", modules: ["quinn"], modeledFor: "0.11.x" },
      rust: RUST, crypto: CRYPTO,
    }],
  };
}

export default quinn;
