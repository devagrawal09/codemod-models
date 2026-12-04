import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "tokio_rustls",
  "kind": "tls",
  "note": "tokio-rustls TLS streams: the key exchange and certificate algorithms are negotiated with the peer"
};

/**
 * tokio-rustls: async TLS streams over rustls. Negotiated algorithms.
 *
 * ```ts
 * const crates = [...tokioRustls().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function tokioRustls() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "tokio-rustls", ecosystem: "crates", modules: ["tokio_rustls"], modeledFor: "0.26.x" }, rust: RUST }],
  };
}

export default tokioRustls;
