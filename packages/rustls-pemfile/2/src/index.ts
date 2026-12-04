import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts for the Rust pass: known, and no path of it is a public-key operation (it only decodes PEM to DER). */
const RUST: RustCrate = {
  "crate": "rustls_pemfile",
  "kind": "pki",
  "note": "rustls-pemfile: PEM to DER parsing; no cryptographic operation (the parsed keys and certificates carry their algorithms)",
  "notPublicKey": "."
};

/**
 * rustls-pemfile: parses PEM files into DER certificates and keys. No cryptographic operation.
 *
 * ```ts
 * const crates = [...rustlsPemfile().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustlsPemfile() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "rustls-pemfile",ecosystem: "crates",modules: ["rustls_pemfile"],modeledFor: "2.x"}, rust: RUST, none: "rustls-pemfile parses PEM into DER items (certs, private_key, read_one, read_all, ...) and performs no cryptographic operation; the keys and certificates it returns carry their algorithms" }],
  };
}

export default rustlsPemfile;
