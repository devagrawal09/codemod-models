import type { ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** ldap3 does no key generation or signing. TLS is native-tls (default `tls` feature) or rustls (`tls-rustls`). */
const RUST: RustCrate = {
  "crate": "ldap3",
  "kind": "tls",
  "note": "ldap3: an LDAP client. It generates no keys and signs nothing. TLS (default feature) uses native-tls. Verification is on by default with the crate-built connector; a caller-supplied connector or config controls verification itself",
  "notPublicKey": "(^|::)(SearchEntry|Scope|DerefAliases|Mod|LdapError|filter)(::|$)",
  "tlsMethods": ["set_no_tls_verify", "set_starttls"],
  "tlsBuilderPassthrough": ["set_conn_timeout"],
  "returns": {
    "LdapConnSettings::set_connector": { "type": "LdapConnSettings" },
    "LdapConnSettings::set_config": { "type": "LdapConnSettings" }
  }
};

const tls = (api: string, note: string): CryptoOp => ({
  api, operation: "tls-config", function: "key_exchange", protocol: "TLS", note,
});
const VERIFY = "affects only crate-built TLS configuration. Native TLS sets danger_accept_invalid_certs, not a hostname override; rustls bypasses certificate and handshake-signature checks (src/conn.rs:69-116,553-620)";
const CRYPTO: CryptoOp[] = [
  ...["LdapConn", "LdapConnAsync"].flatMap((receiver) =>
    ["new", "from_url", "with_settings", "from_url_with_settings"].map((method) =>
      tls(`${receiver}::${method}`, "ldaps:// negotiates TLS; ldap:// stays cleartext unless StartTLS is requested via custom settings."))),
  tls("LdapConnSettings().set_no_tls_verify", VERIFY),
  tls("LdapConnSettings().set_starttls", "StartTLS upgrades ldap:// after the TCP connection and before LDAP bind (src/conn.rs:475-537). Uses the configured verification settings."),
  tls("LdapConnSettings().set_connector", "Uses the supplied native-tls connector instead of the crate-built connector (tls-native feature, src/conn.rs)."),
  tls("LdapConnSettings().set_config", "Uses the supplied rustls ClientConfig instead of the crate-built configuration (tls-rustls feature, src/conn.rs)."),
];

const SWITCHES: ConfigSwitch[] = [
  { api: "LdapConnSettings().set_no_tls_verify", arg: 0, concern: "tls-verify", unsafe: [true], note: VERIFY },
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
    security: (): LibrarySecurity[] => [{ library: { name: "ldap3", ecosystem: "crates", modules: ["ldap3"], modeledFor: "0.12.x" }, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default ldap3;
