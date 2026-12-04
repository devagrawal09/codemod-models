import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "rustls",
  "kind": "tls",
  "note": "rustls TLS: the key exchange and certificate signature algorithms are negotiated with the peer",
  "tlsMethods": [
    "with_root_certificates",
    "with_webpki_verifier",
    "with_custom_certificate_verifier",
    "with_client_cert_verifier",
    "with_client_auth_cert",
    "with_no_client_auth",
    "with_single_cert",
    "with_single_cert_with_ocsp",
    "with_cert_resolver",
    "with_client_cert_resolver",
    "with_protocol_versions",
    "with_safe_default_protocol_versions",
    "set_certificate_verifier",
    "add_parsable_certificates"
  ]
};

/**
 * rustls: TLS. Which builder calls set what a connection accepts; the key exchange and certificate algorithms are negotiated.
 *
 * ```ts
 * const crates = [...rustls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "rustls", ecosystem: "crates", modules: ["rustls"], modeledFor: "0.23.x" }, rust: RUST }],
  };
}

export default rustls;
