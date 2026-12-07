import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const P256: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-256 with SHA-256", "parameters": "P-256", "key_bits": 256, "function": "signature" };
const P384: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };
const ED: Asset = { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" };
const RSA = (hash: string): Asset => ({ "family": "RSA", "algorithm": `RSASSA-PKCS1-v1_5 with ${hash}`, "key_bits": null, "function": "signature" });

const DEFAULT_NOTE = "the library default when no certificate is configured: DtlsTransport::new generates a self-signed certificate with SignatureScheme::EcdsaP256Sha256 (rtc 0.21.2, the private dependency, src/peer_connection/transport/dtls/mod.rs:101-108). with_certificates replaces it. The webrtc crate re-exports RTCCertificate and does no crypto itself (scripts/check-crypto-boundary.py)";

const RUST: RustCrate = {
  "crate": "webrtc",
  "kind": "multi",
  "note": "webrtc: DTLS certificates. With none configured, the connection generates ECDSA P-256. RTCCertificate::generate takes an explicit SignatureScheme (no default on that call)",
  "notPublicKey": "(^|::)(data_channel|media_stream|rtp_transceiver|interceptor|statistics)(::|$)",
  "constants": [
    { "pattern": "SignatureScheme::EcdsaP256Sha256\\b", "asset": P256, "note": "maps to rcgen PKCS_ECDSA_P256_SHA256 (rtc certificate/mod.rs:735). Also the default when certificates is empty (dtls/mod.rs:104-107)" },
    { "pattern": "SignatureScheme::EcdsaP384Sha384\\b", "asset": P384, "note": "rtc certificate/mod.rs:736" },
    { "pattern": "SignatureScheme::Ed25519\\b", "asset": ED, "note": "rtc certificate/mod.rs:734" },
    { "pattern": "SignatureScheme::RsaPkcs1Sha256\\b", "asset": RSA("SHA-256"), "note": "rtc certificate/mod.rs:737. The modulus is the crypto provider's; this crate does not set a bit length" },
    { "pattern": "SignatureScheme::RsaPkcs1Sha384\\b", "asset": RSA("SHA-384"), "note": "rtc certificate/mod.rs:738. The modulus is the provider's" },
    { "pattern": "SignatureScheme::RsaPkcs1Sha512\\b", "asset": RSA("SHA-512"), "note": "rtc certificate/mod.rs:739. The modulus is the provider's" },
    { "pattern": "RTCPeerConnection::new\\b|RTCConfiguration::default\\b", "asset": P256, "note": DEFAULT_NOTE }
  ],
  "exports": ["peer_connection::RTCPeerConnection", "peer_connection::certificate::RTCCertificate", "peer_connection::crypto::SignatureScheme"]
};

const CRYPTO: CryptoOp[] = [
  { "api": "RTCPeerConnection::new", "operation": "keygen", "function": "signature", "protocol": "DTLS", "algorithm": [{ "fixed": P256 }], "note": DEFAULT_NOTE },
  { "api": "RTCCertificate::generate", "operation": "keygen", "function": "signature", "protocol": "DTLS", "note": "the SignatureScheme argument decides (rtc certificate/mod.rs:378-384). No default on this call. Re-exported from rtc" },
  { "api": "RTCCertificate::from_pkcs8", "operation": "key-import", "function": "signature", "protocol": "DTLS", "algorithm": [{ "fromKey": true }], "key": 3, "note": "imports a PKCS#8 key for the given scheme (rtc certificate/mod.rs:393-407)" }
];

/**
 * webrtc 0.21: WebRTC. The crate itself does no cryptography; rtc 0.21.2 (a private dependency) generates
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
