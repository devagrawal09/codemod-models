import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const P256: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-256 with SHA-256", "parameters": "P-256", "key_bits": 256, "function": "signature" };
const P384: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };
const ED: Asset = { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" };
const RSA = (hash: string): Asset => ({ "family": "RSA", "algorithm": `RSASSA-PKCS1-v1_5 with ${hash}`, "key_bits": null, "function": "signature" });

const DEFAULT_NOTE = "if the configuration has no certificates, rtc generates a self-signed ECDSA P-256/SHA-256 certificate during build (rtc 0.21.3 src/peer_connection/transport/dtls/mod.rs:97-112). A configured certificate may use a different algorithm";

const RUST: RustCrate = {
  "crate": "webrtc",
  "kind": "multi",
  "note": "webrtc: DTLS certificates. With none configured, the connection generates ECDSA P-256. RTCCertificate::generate takes an explicit SignatureScheme (no default on that call)",
  "notPublicKey": "(^|::)(data_channel|media_stream|rtp_transceiver)(::|$)",
  "constants": [
    { "pattern": "SignatureScheme::EcdsaP256Sha256\\b", "asset": P256, "note": "maps to rcgen PKCS_ECDSA_P256_SHA256 (rtc certificate/mod.rs:735). Also the default when certificates is empty (dtls/mod.rs:104-107)" },
    { "pattern": "SignatureScheme::EcdsaP384Sha384\\b", "asset": P384, "note": "rtc certificate/mod.rs:736" },
    { "pattern": "SignatureScheme::Ed25519\\b", "asset": ED, "note": "rtc certificate/mod.rs:734" },
    { "pattern": "SignatureScheme::RsaPkcs1Sha256\\b", "asset": RSA("SHA-256"), "note": "rtc certificate/mod.rs:737. Built-in providers support this for import, not generation; the modulus is the imported key's" }
  ],
  "exports": ["peer_connection::RTCPeerConnection", "peer_connection::PeerConnectionBuilder", "peer_connection::RTCCertificate", "peer_connection::crypto::SignatureScheme"]
};

const CRYPTO: CryptoOp[] = [
  { "api": "PeerConnectionBuilder().build", "operation": "other", "function": "signature", "protocol": "DTLS", "note": DEFAULT_NOTE },
  { "api": "RTCCertificate::generate", "operation": "keygen", "function": "signature", "protocol": "DTLS", "note": "the explicit SignatureScheme at argument 1 decides, subject to provider support. Built-in providers generate Ed25519, P-256 or P-384; no default (rtc certificate/mod.rs:378-384)" },
  { "api": "RTCCertificate::from_pkcs8", "operation": "key-import", "function": "signature", "protocol": "DTLS", "algorithm": [{ "fromKey": true }], "key": 3, "note": "imports PKCS#8 key bytes for the explicit SignatureScheme at argument 1, subject to provider support (rtc certificate/mod.rs:393-407)" }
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
    security: (): LibrarySecurity[] => [{ library: { name: "webrtc", ecosystem: "crates", modules: ["webrtc"], modeledFor: "0.21.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default webrtc;
