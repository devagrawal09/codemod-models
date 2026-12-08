import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const RSA: Asset = { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256", "key_bits": null, "function": "signature" };
const ED: Asset = { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" };

/**
 * DKIM is an optional feature (not default). TLS is. kind `tls` so a connection with no DKIM constant is negotiated
 * TLS; a `DkimSigningAlgorithm` in the statement picks the signature (assetOf tries constants before the tls fallback).
 */
const RUST: RustCrate = {
  "crate": "lettre",
  "kind": "tls",
  "note": "lettre: SMTP TLS is the platform or rustls backend (default feature native-tls, minimum TLS 1.2). DKIM signing (`dkim` feature, not default) is RSA PKCS#1 v1.5 SHA-256 or Ed25519; the caller picks, there is no default algorithm",
  // `builder_dangerous` / `unencrypted_localhost` build a plaintext transport (no TLS; transport/smtp/async_transport.rs).
  "notPublicKey": "(^|::)(Address|Mailbox|Message|header|EmailAddress|transport::smtp::error|Error|builder_dangerous|unencrypted_localhost)(::|$)",
  "tlsMethods": ["dangerous_accept_invalid_certs", "dangerous_accept_invalid_hostnames", "set_min_tls_version", "add_root_certificate"],
  "constants": [
    { "pattern": "DkimSigningAlgorithm::Rsa\\b", "asset": RSA, "note": "dkim feature (not default). PKCS#1 PEM only (src/message/dkim.rs:57-61, 114-131). Signs with Pkcs1v15Sign::<Sha256> (dkim.rs:414-418). The modulus is the key's. No key generation" },
    { "pattern": "DkimSigningAlgorithm::Ed25519\\b", "asset": ED, "note": "dkim feature. Import takes base64 of a 32-byte private key, not PEM; signing uses the SHA-256 header digest (dkim.rs:114-145,410-423)" }
  ]
};

const CRYPTO: CryptoOp[] = [
  // Both transport types are re-exported at the crate root as well as transport::smtp.
  ...["SmtpTransport", "AsyncSmtpTransport"].flatMap((transport) =>
    ["", "transport::smtp::"].flatMap((prefix): CryptoOp[] => [
      { api: `${prefix}${transport}::relay`, operation: "tls-config", function: "key_exchange", protocol: "TLS", note: "configures implicit TLS on port 465 and uses the relay hostname for certificate validation" },
      { api: `${prefix}${transport}::starttls_relay`, operation: "tls-config", function: "key_exchange", protocol: "TLS", note: "requires STARTTLS on port 587 and uses the relay hostname for certificate validation" },
    ]),
  ),
  { "api": "TlsParameters::new", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "builder defaults: CertificateStore::Default, invalid certs and hostnames rejected, min TLS 1.2 (src/transport/smtp/client/tls.rs:226-236)" },
  { "api": "TlsParametersBuilder().build", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "rustls if that feature is on, else native-tls, else boring-tls (tls.rs:331-337). Default features enable native-tls, not rustls (Cargo.toml features)" },
  { "api": "Message().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "dkim feature. The DkimSigningKey's algorithm decides (message/mod.rs, dkim.rs:414-422). No default algorithm" },
  { "api": "DkimSigningKey::new", "operation": "key-import", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "caller passes DkimSigningAlgorithm::Rsa or Ed25519 (dkim.rs:124-127). No default" }
];

/**
 * lettre 0.11: SMTP client. TLS defaults to native-tls, minimum TLS 1.2. DKIM (`dkim` feature, off by default)
 * signs with the caller's RSA or Ed25519 key; there is no default signing algorithm.
 *
 * ```ts
 * const crates = [...lettre().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function lettre() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "lettre", ecosystem: "crates", modules: ["lettre"], modeledFor: "0.11.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default lettre;
