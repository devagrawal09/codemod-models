import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "signature",
  "kind": "multi",
  "note": "RustCrypto signature traits: the implementing type decides the algorithm",
  "traits": [
    "Verifier",
    "Signer",
    "DigestVerifier",
    "DigestSigner",
    "PrehashVerifier",
    "PrehashSigner",
    "RandomizedSigner"
  ]
};

/**
 * signature: the RustCrypto signing and verifying traits. The implementing type decides the algorithm.
 *
 * ```ts
 * const crates = [...signature().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function signature() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "signature", ecosystem: "crates", modules: ["signature"], modeledFor: "2.x" }, rust: RUST }],
  };
}

export default signature;
