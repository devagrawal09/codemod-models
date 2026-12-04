import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "hyper_rustls",
  "kind": "tls",
  "note": "hyper-rustls HTTPS connector: the key exchange and certificate algorithms are negotiated with the peer",
  "tlsMethods": [
    "with_tls_config",
    "with_native_roots",
    "with_webpki_roots",
    "with_platform_verifier",
    "with_provider_and_native_roots",
    "with_provider_and_webpki_roots",
    "with_provider_and_platform_verifier"
  ]
};

/**
 * hyper-rustls: HTTPS connectors over rustls. Negotiated algorithms; the builder chooses trust roots.
 *
 * ```ts
 * const crates = [...hyperRustls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function hyperRustls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "hyper-rustls", ecosystem: "crates", modules: ["hyper_rustls"], modeledFor: "0.27.x" }, rust: RUST }],
  };
}

export default hyperRustls;
