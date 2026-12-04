import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "pkcs8",
  "kind": "pki",
  "note": "pkcs8 private key encoding: the key's algorithm is data carried by the key"
};

/**
 * pkcs8: PKCS#8 private key encoding. The key's algorithm is data carried by the key.
 *
 * ```ts
 * const crates = [...pkcs8().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function pkcs8() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "pkcs8", ecosystem: "crates", modules: ["pkcs8"], modeledFor: "0.10.x" }, rust: RUST }],
  };
}

export default pkcs8;
