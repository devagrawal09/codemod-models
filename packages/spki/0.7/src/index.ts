import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "spki",
  "kind": "pki",
  "note": "spki SubjectPublicKeyInfo: the algorithm identifier is data carried by the key"
};

/**
 * spki: X.509 SubjectPublicKeyInfo. The algorithm identifier is data carried by the key.
 *
 * ```ts
 * const crates = [...spki().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function spki() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "spki", ecosystem: "crates", modules: ["spki"], modeledFor: "0.7.x" }, rust: RUST }],
  };
}

export default spki;
