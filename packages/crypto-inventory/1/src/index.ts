import type { SgNode } from "codemod/ast-grep";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { type AuditOutput, type Parts, type ReadonlyDeep, assemble } from "./assemble.ts";
import { type Review, type Run, cbomOf, finalize } from "./formats.ts";
import { jsInventory } from "./js.ts";
import { type RustReexport, rustInventory } from "./rust.ts";
import { crateVersions, pickRust } from "./versions.ts";

export type { EntryAt, FileScan, HeaderFact, Hop, Lookalike, Marker, Reach, Use } from "./js.ts";
export type { RustFileScan, RustHeader, RustReexport, RustUse } from "./rust.ts";
export { rustCallToken } from "./rust.ts";
export type { AuditOutput, CandidateLike, CommandLike, Failure, JsFile, NotCovered, Parts, Pass, TextFile } from "./assemble.ts";
export type { FindingSites, Review, Run } from "./formats.ts";
export { ALGORITHM_ALLOWLIST, CURVES, JWA, KEY_TYPES, PUBLIC_KEY_LITERAL, SIGNATURE_HEADER, WEBCRYPTO } from "./vocab.ts";
export { namesFromGlob, useBindings } from "./globs.ts";
export { literalKeys } from "./literals.ts";
export { cargoSatisfies, crateVersions, pickRust } from "./versions.ts";

/**
 * The public-key crypto inventory. It classifies calls from the `crypto` facts of the libraries
 * (and the `rust` facts of the crates) it is given, and knows no library itself:
 *
 * ```ts
 * const facts = securityFacts();
 * const ctx = facts.context(libraries, "typescript");
 * const scan = await cryptoInventory().scan(root, ctx);
 * const rust = await cryptoInventory().scanRust(root, crates, reexports);
 * const output = cryptoInventory().assemble(parts);
 * const findings = cryptoInventory().findings(output);
 * ```
 *
 * Verdicts: `confirmable` (code fixes family, algorithm and key size), `needs_validation` (the
 * algorithm or size is not in code), `rejected` (the name is repository code), `out_of_scope`
 * (hash, MAC, symmetric or random).
 */
export function cryptoInventory() {
  const js = jsInventory();
  const rust = rustInventory();
  const runs = (output: AuditOutput | readonly Run[]): readonly Run[] => (Array.isArray(output) ? (output as readonly Run[]) : [{ name: (output as AuditOutput).scope.name, output: output as AuditOutput }]);
  return {
    /** Modeled crypto calls and asymmetric JWK object literals in JavaScript or TypeScript. */
    scan: js.scan,
    /** Walk callers from the function containing this site to package and framework entry points. */
    reachOf: js.reachOf,
    /** The `pub use` lines of one Rust file that re-export a modeled crate. `versions` is the crate versions Cargo.lock installs for this file. */
    rustReexports: (root: SgNode, path: string, crates: readonly LibrarySecurity[], versions: Record<string, string> = {}): RustReexport | null => rust.reexports(root, path, crates, versions),
    /** Every use of a modeled crate in one Rust file, classified by the crate's facts. Several facts for one crate are picked by `versions`. */
    scanRust: (root: SgNode, crates: readonly LibrarySecurity[], reexports: readonly ReadonlyDeep<RustReexport>[], versions: Record<string, string> = {}) => rust.scan(root, crates, reexports as readonly RustReexport[], versions),
    /** One fact per crate, by the version Cargo.lock installs (else the Cargo.toml requirement). */
    pickRust,
    /** Crate versions a file's Cargo.toml / Cargo.lock install. `read` returns a file's text, or null when it is absent. */
    crateVersions,
    /** The `pqc-audit/2` output from what the passes gave. */
    assemble: (parts: ReadonlyDeep<Parts>): AuditOutput => assemble(parts as Parts),
    /** Upstream-schema findings (migrate-post-quantum @ 6f636d23) of one output, or of several named runs joined on signature headers. */
    findings: (output: AuditOutput | readonly Run[], review?: Review): any[] => finalize(runs(output), { review }).findings,
    /** The upstream-schema coverage ledger. */
    coverageLedger: (output: AuditOutput | readonly Run[], review?: Review): any[] => finalize(runs(output), { review }).ledger,
    /** A CycloneDX 1.6 CBOM of the confirmed findings. */
    cbom: (output: AuditOutput | readonly Run[], options: { review?: Review; asOf?: string } = {}) => finalize(runs(output), options).cbom,
    /** A human report in Markdown. */
    report: (output: AuditOutput | readonly Run[], options: { review?: Review; asOf?: string } = {}): string => finalize(runs(output), options).report,
    /** All of the above at once, plus the cross-repository header contract. */
    finalize: (output: ReadonlyDeep<AuditOutput> | readonly ReadonlyDeep<Run>[], options: { review?: Review; asOf?: string } = {}) => finalize(runs(output as AuditOutput | readonly Run[]), options),
    /** A CBOM from findings already made. */
    cbomOf,
  };
}

export default cryptoInventory;
