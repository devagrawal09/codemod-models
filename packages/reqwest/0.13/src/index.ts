import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const METHODS: Record<string, string> = {
  https_only: "Restricts accepted URL schemes, without performing a handshake.",
  danger_accept_invalid_certs: "Deprecated alias for tls_danger_accept_invalid_certs.",
  tls_danger_accept_invalid_certs: "Controls chain verification; true accepts invalid certificates.",
  identity: "Configures the client certificate and key for mTLS; does not parse the identity.",
  tls_backend_rustls: "Selects the rustls transport backend, not an algorithm.",
  use_rustls_tls: "Deprecated alias for tls_backend_rustls.",
};
const CRYPTO: CryptoOp[] = [
  { api: "Identity::from_pem", operation: "key-import", protocol: "TLS", key: 0, note: "Reads client certificate(s) and private key from a combined PEM bundle." },
  ...Object.entries(METHODS).map(([method, note]): CryptoOp => ({
    api: `ClientBuilder().${method}`, operation: "tls-config", protocol: "TLS", note,
  })),
];
const RUST: RustCrate = {
  crate: "reqwest",
  kind: "tls",
  note: "reqwest's HTTP client TLS settings and mTLS identity",
  notPublicKey: "^(?!(?:::)?reqwest::Identity::from_pem$).",
  returns: {
    "Identity::from_pem": { type: "Identity", fallible: true },
    "Client::builder": { type: "ClientBuilder" },
    "ClientBuilder::new": { type: "ClientBuilder" },
    ...Object.fromEntries(Object.keys(METHODS).map((method) => [`ClientBuilder::${method}`, { type: "ClientBuilder" }])),
    "ClientBuilder::redirect": { type: "ClientBuilder" },
    "ClientBuilder::default_headers": { type: "ClientBuilder" },
    "ClientBuilder::gzip": { type: "ClientBuilder" },
    "ClientBuilder::connection_verbose": { type: "ClientBuilder" },
    "ClientBuilder::pool_idle_timeout": { type: "ClientBuilder" },
    "ClientBuilder::pool_max_idle_per_host": { type: "ClientBuilder" },
  },
};

export function reqwest() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "reqwest", ecosystem: "crates", modules: ["reqwest"], modeledFor: "0.13.x" },
      rust: RUST,
      crypto: CRYPTO,
    }],
  };
}

export default reqwest;
