import type { Asset, ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const P256: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-256 with SHA-256", "parameters": "P-256", "key_bits": 256, "function": "signature" };
const P384: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };
const ED: Asset = { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" };
const RSA = (hash: string): Asset => ({ "family": "RSA", "algorithm": `RSASSA-PKCS1-v1_5 with ${hash}`, "key_bits": null, "function": "signature" });

const DEFAULT_NOTE = "if the configuration has no certificates, rtc generates a self-signed ECDSA P-256/SHA-256 certificate during build (rtc 0.21.3 src/peer_connection/transport/dtls/mod.rs:97-112). A configured certificate may use a different algorithm";

// The public names are under peer_connection, even when imported as a bare type.
const PEER = "peer_connection::PeerConnectionBuilder";
const CERT = "peer_connection::RTCCertificate";
const CONFIG = "peer_connection::RTCConfigurationBuilder";
const SETTINGS = "peer_connection::SettingEngineBuilder";
const POLICY = [
  ["with_crypto_provider", "the provider supplies signing and key exchange implementations"],
  ["with_dtls_cipher_suites", "sets permitted DTLS cipher suites, not a negotiated suite"],
  ["with_disable_certificate_fingerprint_verification", "controls certificate fingerprint verification"],
  ["with_allow_insecure_verification_algorithm", "controls whether insecure verification algorithms are accepted"],
  ["with_sdp_media_level_fingerprints", "controls where certificate fingerprints are advertised in SDP"],
] as const;
const fluent = (type: string, methods: readonly string[]) =>
  Object.fromEntries(methods.map((method) => [`${type}::${method}`, { type }]));

const RUST: RustCrate = {
  "crate": "webrtc",
  "kind": "multi",
  "note": "webrtc: DTLS certificates. With none configured, the connection generates ECDSA P-256. RTCCertificate::generate takes an explicit SignatureScheme (no default on that call)",
  "notPublicKey": "(^|::)(data_channel|media_stream|rtp_transceiver)(::|$)|(?:PeerConnectionBuilder|RTCConfigurationBuilder|SettingEngineBuilder)::(?:new|default)$",
  "constants": [
    { "pattern": "SignatureScheme::EcdsaP256Sha256\\b", "asset": P256, "note": "maps to rcgen PKCS_ECDSA_P256_SHA256 (rtc certificate/mod.rs:735). Also the default when certificates is empty (dtls/mod.rs:104-107)" },
    { "pattern": "SignatureScheme::EcdsaP384Sha384\\b", "asset": P384, "note": "rtc certificate/mod.rs:736" },
    { "pattern": "SignatureScheme::Ed25519\\b", "asset": ED, "note": "rtc certificate/mod.rs:734" },
    { "pattern": "SignatureScheme::RsaPkcs1Sha256\\b", "asset": RSA("SHA-256"), "note": "rtc certificate/mod.rs:737. Built-in providers support this for import, not generation; the modulus is the imported key's" }
  ],
  "exports": ["peer_connection::RTCPeerConnection", PEER, CERT, CONFIG, SETTINGS, "peer_connection::crypto::SignatureScheme"],
  "returns": {
    ...fluent(PEER, [
      "with_configuration", "with_media_engine", "with_setting_engine", "with_interceptor_registry",
      "with_runtime", "with_handler", "with_udp_addrs", "with_tcp_addrs",
      "with_dedicated_reactor_pool_size", "with_data_channel_send_buffer_limit",
    ]),
    ...fluent(CONFIG, [
      "with_ice_servers", "with_ice_transport_policy", "with_bundle_policy", "with_rtcp_mux_policy",
      "with_peer_identitys", "with_certificates", "with_ice_candidate_pool_size",
    ]),
    ...fluent(SETTINGS, [
      ...POLICY.map(([method]) => method), "with_srtp_protection_profiles", "with_answering_dtls_role",
      "with_srtp_profile_selection", "with_turn_allocation_refresh_interval_cap", "with_ice_timeouts",
      "with_dcep_handshake_timeout", "with_ice_connection_attempts", "with_host_acceptance_min_wait",
      "with_srflx_acceptance_min_wait", "with_prflx_acceptance_min_wait", "with_relay_acceptance_min_wait",
      "with_lite", "with_network_types", "with_nat_1to1_ips", "with_multicast_dns_timeout", "with_multicast_dns_mode",
      "with_multicast_dns_local_name", "with_multicast_dns_local_ip", "with_ice_credentials",
      "with_dtls_replay_protection_window", "with_srtp_replay_protection_window", "with_srtcp_replay_protection_window",
      "with_include_loopback_candidate", "with_discard_local_candidates_during_ice_restart",
      "with_disable_media_engine_copy", "with_disable_media_engine_multiple_codecs", "with_receive_mtu",
      "with_mid_generator", "with_sctp_max_message_size", "with_sctp_max_receive_buffer_size",
      "with_sctp_mtu", "with_sctp_weighted_fair_queueing", "with_ignore_rid_pause_for_recv",
      "with_write_ssrc_attributes_for_simulcast",
    ]),
    [`${CONFIG}::build`]: { type: "peer_connection::RTCConfiguration" },
    [`${SETTINGS}::build`]: { type: "peer_connection::SettingEngine" },
    ...Object.fromEntries(["generate", "from_pkcs8", "from_pem", "generate_from_signing_key"]
      .map((method) => [`${CERT}::${method}`, { type: CERT, fallible: true }])),
    ...fluent(CERT, ["from_existing", "from_signing_key"]),
  }
};

const CRYPTO: CryptoOp[] = [
  { api: `${PEER}().build`, operation: "other", function: "signature", protocol: "DTLS", note: DEFAULT_NOTE },
  { api: `${CONFIG}().with_certificates`, operation: "tls-config", function: "signature", protocol: "DTLS", note: "provides existing identity certificates; does not create a key" },
  ...POLICY.map(([method, note]): CryptoOp => ({
    api: `${SETTINGS}().${method}`, operation: "tls-config", protocol: "DTLS",
    function: method === "with_dtls_cipher_suites" ? "key_exchange" : "other", note,
  })),
  { api: `${CERT}::generate`, operation: "keygen", function: "signature", protocol: "DTLS", note: "the explicit SignatureScheme at argument 1 decides, subject to provider support; no default" },
  { api: `${CERT}::from_pkcs8`, operation: "key-import", function: "signature", protocol: "DTLS", algorithm: [{ fromKey: true }], key: 3, note: "imports PKCS#8 bytes for the explicit SignatureScheme at argument 1" },
  { api: `${CERT}::from_pem`, operation: "key-import", function: "signature", protocol: "DTLS", key: 0, note: "loads a certificate and its private key" },
  { api: `${CERT}::from_signing_key`, operation: "other", function: "signature", protocol: "DTLS", key: 1, note: "packages an existing signing key with a certificate chain; does not sign or import bytes" },
  { api: `${CERT}::generate_from_signing_key`, operation: "sign", function: "signature", protocol: "DTLS", algorithm: [{ fromKey: true }], key: 2, note: "self-signs a certificate using an existing provider-owned key; does not generate a key" },
  { api: `${CERT}::from_existing`, operation: "other", function: "signature", protocol: "DTLS", note: "wraps an existing DTLS certificate and private key" },
  { api: `${CERT}().serialize_pem`, operation: "key-export", function: "signature", protocol: "DTLS", note: "exports the certificate and PKCS#8 private key if the provider allows it" },
  { api: `${CERT}().get_fingerprints`, operation: "other", scope: "symmetric", protocol: "DTLS", note: "hashes a certificate chain with SHA-256; does not verify a signature" },
];

const SWITCHES: ConfigSwitch[] = [
  { api: `${SETTINGS}().with_disable_certificate_fingerprint_verification`, concern: "tls-verify", arg: 0, unsafe: [true] },
  { api: `${SETTINGS}().with_allow_insecure_verification_algorithm`, concern: "tls-verify", arg: 0, unsafe: [true] },
];

/**
 * webrtc 0.21: WebRTC. The crate itself does no cryptography; rtc (a private dependency) generates
 * the DTLS certificate. With no certificate configured, that is ECDSA P-256.
 *
 * ```ts
 * const crates = [...webrtc().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function webrtc() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "webrtc", ecosystem: "crates", modules: ["webrtc"], modeledFor: "0.21.x" }, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default webrtc;
