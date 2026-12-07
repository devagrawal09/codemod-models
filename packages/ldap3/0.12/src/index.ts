import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** ldap3 does no key generation or signing. TLS is native-tls (default `tls` feature) or rustls (`tls-rustls`). */
const RUST: RustCrate = {
  "crate": "ldap3",
  "kind": "tls",
  "note": "ldap3: an LDAP client. It generates no keys and signs nothing. TLS (default feature) uses native-tls. Verification is on by default with the crate-built connector; a caller-supplied connector or config controls verification itself",
  "notPublicKey": "(^|::)(SearchEntry|Scope|DerefAliases|Mod|LdapError|filter)(::|$)",
  "tlsMethods": ["set_no_tls_verify", "set_starttls"],
  "tlsBuilderPassthrough": ["set_conn_timeout"]
};

const CRYPTO: CryptoOp[] = [
  { "api": "LdapConn::new", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "uses default settings (src/sync.rs:40-47): ldaps:// negotiates TLS and ldap:// stays cleartext unless StartTLS is requested via custom settings" },
  { "api": "LdapConnSettings().set_no_tls_verify", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "affects only crate-built TLS configuration. Native TLS sets danger_accept_invalid_certs, not a hostname override; rustls bypasses certificate and handshake-signature checks (src/conn.rs:69-116,553-620)" },
  { "api": "LdapConnSettings().set_starttls", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "StartTLS upgrades ldap:// after the TCP connection and before LDAP bind (src/conn.rs:475-537). Same verification settings" }
];

/**
 * ldap3 0.12: LDAP client. No public-key operation of its own. TLS verification is on by default
 * for the crate-built connector; caller-supplied TLS configuration controls its own verification.
 *
 * ```ts
 * const crates = [...ldap3().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function ldap3() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "ldap3", ecosystem: "crates", modules: ["ldap3"], modeledFor: "0.12.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default ldap3;
