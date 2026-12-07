import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** ldap3 does no key generation or signing. TLS is native-tls (default `tls` feature) or rustls (`tls-rustls`). */
const RUST: RustCrate = {
  "crate": "ldap3",
  "kind": "tls",
  "note": "ldap3: an LDAP client. It generates no keys and signs nothing. TLS (default feature) is native-tls; verification is on unless set_no_tls_verify(true). The platform library or rustls negotiates",
  "notPublicKey": "(^|::)(SearchEntry|Scope|DerefAliases|Mod|LdapError|filter)(::|$)",
  "tlsMethods": ["set_no_tls_verify", "set_starttls"]
};

const CRYPTO: CryptoOp[] = [
  { "api": "LdapConn::new", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "ldaps:// uses the settings' connector. Default LdapConnSettings: no_tls_verify false, starttls false (src/conn.rs:225-235)" },
  { "api": "LdapConnSettings().set_no_tls_verify", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "true builds the native connector with danger_accept_invalid_certs(true), or a rustls verifier that accepts everything (conn.rs:301, 614-621, 605-610)" },
  { "api": "LdapConnSettings().set_starttls", "operation": "tls-config", "function": "key_exchange", "protocol": "TLS", "note": "STARTTLS after the LDAP bind socket is up (conn.rs:280-282). Same verification settings" }
];

/**
 * ldap3 0.12: LDAP client. No public-key operation of its own. TLS verification is on unless
 * `set_no_tls_verify(true)`.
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
