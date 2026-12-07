import type { ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/**
 * The crate's crypto facts for the Rust pass. native-tls wraps the platform TLS library (OpenSSL on Linux and other
 * Unix, SChannel on Windows, Secure Transport on macOS / iOS) and exposes no cipher-suite, group or signature
 * setting: the key exchange and certificate algorithms are the platform library's defaults, negotiated at
 * connection time.
 */
const RUST: RustCrate = {
  "crate": "native_tls",
  "kind": "tls",
  "note": "native-tls: the platform TLS library (OpenSSL, SChannel or Secure Transport) negotiates; native-tls sets only versions, roots, identity and verification switches",
  "notPublicKey": "(^|::)(Error|HandshakeError|MidHandshakeTlsStream|Protocol)(::|$)",
  "tlsMethods": ["danger_accept_invalid_certs", "danger_accept_invalid_hostnames", "min_protocol_version", "max_protocol_version", "disable_built_in_roots", "add_root_certificate", "use_sni"]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "TlsConnector::new", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "builder() defaults: min_protocol Some(Tlsv12), max None, built-in roots, SNI and certificate / hostname verification on (lib.rs:481-505)" },
  { "api": "TlsConnector::builder", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "lib.rs:487" },
  { "api": "TlsConnector().connect", "operation": "key-agreement", "function": "key_exchange", "protocol": "TLS", "note": "the platform library negotiates the key exchange (lib.rs:514)" },
  { "api": "TlsAcceptor::new", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "key": 0, "note": "server; the Identity's key and certificate decide the signature algorithm (lib.rs:621)" },
  { "api": "TlsAcceptor::builder", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "key": 0, "note": "min_protocol Some(Tlsv12) (lib.rs:629-633)" },
  { "api": "Identity::from_pkcs12", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0, "note": "lib.rs:165" },
  { "api": "Identity::from_pkcs8", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 1, "note": "PEM certificate chain + PKCS#8 key (lib.rs:178)" },
  { "api": "Certificate::from_pem", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0, "note": "lib.rs:197; also from_der (190), stack_from_pem (204)" },
  { "api": "TlsStream().peer_certificate", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "note": "lib.rs:687" }
];

/** Settings that weaken verification or the protocol version (`TlsConnectorBuilder` / `TlsAcceptorBuilder`). */
const SWITCHES: ConfigSwitch[] = [
  { "api": "TlsConnectorBuilder().danger_accept_invalid_certs", "arg": 0, "concern": "tls-verify", "unsafe": [true], "note": "any certificate is accepted, expired or self-signed or for another host (lib.rs:414-426)" },
  { "api": "TlsConnectorBuilder().danger_accept_invalid_hostnames", "arg": 0, "concern": "tls-verify", "unsafe": [true], "note": "the certificate is not matched to the host name (lib.rs:436-448)" },
  { "api": "TlsConnectorBuilder().min_protocol_version", "arg": 0, "concern": "tls-version", "unsafe": ["None", "Some(Protocol::Sslv3)", "Some(Protocol::Tlsv10)", "Some(Protocol::Tlsv11)"], "note": "default Some(Tlsv12); None is the platform library's lowest (lib.rs:365-377)" },
  { "api": "TlsAcceptorBuilder().min_protocol_version", "arg": 0, "concern": "tls-version", "unsafe": ["None", "Some(Protocol::Sslv3)", "Some(Protocol::Tlsv10)", "Some(Protocol::Tlsv11)"], "note": "default Some(Tlsv12) (lib.rs:543-551)" }
];

/**
 * native-tls: platform TLS (OpenSSL, SChannel, Secure Transport). The platform library negotiates the algorithms;
 * native-tls only sets versions, roots and verification switches.
 *
 * ```ts
 * const crates = [...nativeTls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function nativeTls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "native-tls", ecosystem: "crates", modules: ["native_tls"], modeledFor: "0.2.x" }, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default nativeTls;
