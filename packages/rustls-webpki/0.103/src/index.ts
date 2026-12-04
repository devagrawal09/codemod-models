import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "webpki",
  "kind": "pki",
  "note": "rustls-webpki X.509 path validation: the certificates and their keys carry the signature algorithms"
};

/**
 * rustls-webpki (`webpki` in paths): X.509 certificate path validation. The certificates carry the algorithms.
 *
 * ```ts
 * const crates = [...rustlsWebpki().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustlsWebpki() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "rustls-webpki", ecosystem: "crates", modules: ["webpki"], modeledFor: "0.103.x" }, rust: RUST }],
  };
}

export default rustlsWebpki;
