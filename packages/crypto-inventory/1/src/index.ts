import { jsInventory } from "./js.ts";

export type { FileScan, HeaderFact, Hop, Lookalike, Marker, Reach, Use } from "./js.ts";
export { ALGORITHM_ALLOWLIST, CURVES, JWA, KEY_TYPES, PUBLIC_KEY_LITERAL, SIGNATURE_HEADER, WEBCRYPTO } from "./vocab.ts";

/**
 * The public-key crypto inventory. It classifies calls from the `crypto` facts of the libraries
 * it is given, and knows no library itself:
 *
 * ```ts
 * const facts = securityFacts();
 * const ctx = facts.context(libraries, "typescript");
 * const scan = await cryptoInventory().scan(root, ctx);
 * ```
 *
 * Verdicts: `confirmable` (code fixes family, algorithm and key size), `needs_validation` (the
 * algorithm or size is not in code), `rejected` (the name is repository code), `out_of_scope`
 * (hash, MAC, symmetric or random).
 */
export function cryptoInventory() {
  const js = jsInventory();
  return {
    /** Every call in a JavaScript or TypeScript file that reaches a crypto library, classified. */
    scan: js.scan,
  };
}

export default cryptoInventory;
