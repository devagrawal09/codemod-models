import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** Thin async wrapper. It sets no cipher, version, certificate or verification option (src/lib.rs). */
const RUST: RustCrate = {
  "crate": "tokio_native_tls",
  "kind": "tls",
  "note": "tokio-native-tls: async streams over native-tls, which it re-exports. It sets no cipher, protocol version or certificate. The platform TLS library (native-tls) negotiates; configuration is done on native_tls::TlsConnector",
  "notPublicKey": "(^|::)(Error|HandshakeError|MidHandshakeTlsStream)(::|$)"
};

const CRYPTO: CryptoOp[] = [
  { "api": "TlsConnector::from", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "wraps a native_tls::TlsConnector (src/lib.rs). Algorithms are that connector's" },
  { "api": "TlsConnector().connect", "operation": "key-agreement", "function": "key_exchange", "protocol": "TLS", "note": "delegates to native_tls::TlsConnector::connect (src/lib.rs). No settings of its own" },
  { "api": "TlsAcceptor().accept", "operation": "key-agreement", "function": "key_exchange", "protocol": "TLS", "note": "delegates to native_tls::TlsAcceptor. The Identity's key decides the certificate algorithm" }
];

/**
 * tokio-native-tls 0.3: async wrapper around native-tls. No cipher, version or certificate setting of its own.
 *
 * ```ts
 * const crates = [...tokioNativeTls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function tokioNativeTls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "tokio-native-tls", ecosystem: "crates", modules: ["tokio_native_tls"], modeledFor: "0.3.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default tokioNativeTls;
