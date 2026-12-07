import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const CLIENT = "config::ClientConfigBuilder";
const SERVER = "config::ServerConfigBuilder";
const policies = {
  [CLIENT]: ["with_native_certs", "with_server_certificate_hashes", "with_no_cert_validation",
    "with_custom_tls", "with_custom_transport", "with_custom_tls_and_transport", "build_with_quic_config"],
  [SERVER]: ["with_identity", "with_custom_tls", "with_custom_transport",
    "with_custom_tls_and_transport", "build_with_quic_config"],
} as const;
const policy = Object.entries(policies).flatMap(([type, methods]) =>
  methods.map((method) => [type, method] as const));
const CRYPTO: CryptoOp[] = policy.flatMap(([type, method]) =>
  [`${type}::${method}`, `${type}().${method}`].map((api) => ({
    api, operation: "tls-config", protocol: "TLS", function: "key_exchange",
  })));
const RUST: RustCrate = {
  crate: "wtransport",
  kind: "tls",
  note: "WebTransport over QUIC uses TLS 1.3; certificate policies do not determine a negotiated group or signature algorithm",
  notPublicKey: `^(?!(?:::)?wtransport::(?:${policy.map(([type, method]) => `${type}::${method}`).join("|")})$).`,
  returns: {
    "ClientConfig::builder": { type: CLIENT },
    "config::ClientConfig::builder": { type: CLIENT },
    "ServerConfig::builder": { type: SERVER },
    "config::ServerConfig::builder": { type: SERVER },
    ...Object.fromEntries([CLIENT, SERVER].flatMap((type) =>
      ["with_bind_default", "with_bind_config", "with_bind_address", "with_bind_address_v6", "with_bind_socket"]
        .map((method) => [`${type}::${method}`, { type }]))),
  },
};

export function wtransport() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "wtransport", ecosystem: "crates", modules: ["wtransport"], modeledFor: "0.7.x" },
      rust: RUST, crypto: CRYPTO,
    }],
  };
}

export default wtransport;
