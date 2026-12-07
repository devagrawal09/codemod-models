import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const tlsPolicy = {
  "transport::ClientTlsConfig": [
    "domain_name", "ca_certificate", "ca_certificates", "trust_anchor", "trust_anchors",
    "identity", "with_native_roots", "with_webpki_roots", "with_enabled_roots",
  ],
  "transport::ServerTlsConfig": ["identity", "client_ca_root", "client_auth_optional"],
  "transport::Endpoint": ["tls_config"],
  "transport::Server": ["tls_config"],
} as const;
const policy = Object.entries(tlsPolicy).flatMap(([receiver, methods]) =>
  methods.map((method) => [receiver, method] as const));
const CRYPTO: CryptoOp[] = policy.flatMap(([receiver, method]) =>
  [`${receiver}::${method}`, `${receiver}().${method}`].map((api) => ({
    api, operation: "tls-config", protocol: "TLS", function: "key_exchange",
  })));

const ENDPOINT = "transport::Endpoint";
const RUST: RustCrate = {
  crate: "tonic",
  kind: "tls",
  note: "Tonic configures rustls for gRPC over HTTP/2",
  notPublicKey: `^(?!(?:::)?tonic::(?:${policy.map(([type, method]) => `${type}::${method}`).join("|")})$).`,
  returns: {
    [`${ENDPOINT}::from_shared`]: { type: ENDPOINT, fallible: true },
    [`${ENDPOINT}::from_static`]: { type: ENDPOINT },
    [`${ENDPOINT}::tls_config`]: { type: ENDPOINT, fallible: true },
    ...Object.fromEntries(["timeout", "connect_timeout", "concurrency_limit", "rate_limit",
      "initial_stream_window_size", "initial_connection_window_size", "max_frame_size",
      "tcp_keepalive", "tcp_nodelay", "http2_keep_alive_interval", "keep_alive_timeout",
      "keep_alive_while_idle", "http2_adaptive_window", "user_agent",
    ].map((method) => [`${ENDPOINT}::${method}`, { type: ENDPOINT, ...(method === "user_agent" ? { fallible: true } : {}) }])),
    ...Object.fromEntries(policy.filter(([receiver, method]) => method !== "tls_config")
      .map(([receiver, method]) => [`${receiver}::${method}`, { type: receiver }])),
  },
};

export function tonic() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "tonic", ecosystem: "crates", modules: ["tonic"], modeledFor: "0.14.x" },
      rust: RUST, crypto: CRYPTO,
    }],
  };
}

export default tonic;
