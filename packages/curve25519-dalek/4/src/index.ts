import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "curve25519_dalek",
  "kind": "multi",
  "note": "curve25519-dalek group arithmetic: the protocol built on it decides",
  "constants": [
    {
      "pattern": "MontgomeryPoint|mul_base_clamped|X25519_BASEPOINT",
      "asset": {
        "family": "X25519",
        "algorithm": "X25519",
        "parameters": "X25519",
        "key_bits": 256,
        "function": "key_exchange"
      }
    }
  ]
};

/**
 * curve25519-dalek: Curve25519 group arithmetic (Edwards, Montgomery and Ristretto points). Montgomery points are X25519; the protocol built on the other forms decides.
 *
 * ```ts
 * const crates = [...curve25519Dalek().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function curve25519Dalek() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "curve25519-dalek", ecosystem: "crates", modules: ["curve25519_dalek"], modeledFor: "4.x" }, rust: RUST }],
  };
}

export default curve25519Dalek;
