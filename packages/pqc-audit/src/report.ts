/**
 * The `pqc-report/` output layer: what the workflow writes into the target and prints, from the
 * `pqc-audit/2` output and its upstream-schema forms (`crypto-inventory-1`'s `finalize`). Pure
 * functions, no `codemod/*` imports, so tests run them without the engine.
 *
 * Ported from `@codemod/pqc-audit` 1.0.x (devagrawal09/pqc-audit `workflow.ts`: `renderReport`,
 * `renderCbom`, `renderHtml`, `renderSummaryText`), reading the models workflow's data. New here:
 * reach per finding (`callGraph` callers walked up to `entryPoints` and framework route handlers).
 */

import type { FindingSites, Reach } from "@codemod-models/crypto-inventory-1";
import { isTestPath } from "./test-context.ts";

/** Where the report goes, in the target. Never scanned. */
export const REPORT_DIR = "pqc-report";
/** The review file read by default, in the target. Never scanned. */
export const REVIEW_FILE = ".pqc-review.json";
/** The upstream this is based on. */
export const UPSTREAM = "Factory-AI/migrate-post-quantum@6f636d23bbcb2585ba2bcef72fcd117725a4a403 (MIT)";

type Loc = { file: string; line: number };

/** What the workflow read for the review overlay. */
export interface ReviewLoad {
  source: string | null;
  data: unknown;
  error: string | null;
}

/** The review overlay `finalize` takes: `{ reviewer, note, entries }`, every entry with a unit. */
export interface ReviewOverlay {
  reviewer: string | null;
  note?: string;
  entries: ({ unit: string; file: string; line: number } & Record<string, any>)[];
}

/** The review file's entries that name a place (`file` and `line`), with `unit` defaulted and `line` a number. */
function reviewPlaces(load: ReviewLoad, unit: string): ReviewOverlay["entries"] {
  const data = load.data as any;
  const raw: any[] = Array.isArray(data?.entries) ? data.entries : Array.isArray(data) ? data : [];
  return raw
    .filter((entry) => entry && typeof entry === "object" && typeof entry.file === "string" && Number.isFinite(Number(entry.line)))
    .map((entry) => ({ ...entry, unit: typeof entry.unit === "string" ? entry.unit : unit, line: Number(entry.line) }));
}

/**
 * The review overlay from a review file's JSON: `{ reviewer, note, entries }` or a bare array of
 * entries. An entry without `unit` is for this repository; entries for another unit are kept and
 * match nothing. Lines given as strings are read as numbers. As in 1.0.x, only an entry with a
 * `severity` can confirm a finding: entries without one are left out (and counted, see
 * `reviewIgnored`).
 */
export function reviewOverlay(load: ReviewLoad, unit: string): ReviewOverlay {
  const data = load.data as any;
  const entries = reviewPlaces(load, unit).filter((entry) => entry.severity);
  return { reviewer: typeof data?.reviewer === "string" ? data.reviewer : null, ...(typeof data?.note === "string" ? { note: data.note } : {}), entries };
}

/** Review entries that name a place but have no `severity`: they confirm nothing. */
export function reviewIgnored(load: ReviewLoad, unit: string): number {
  return reviewPlaces(load, unit).filter((entry) => !entry.severity).length;
}

const reviewAt = (overlay: ReviewOverlay, unit: string, file: string, line: number) =>
  overlay.entries.find((entry) => entry.unit === unit && entry.file === file && entry.line === line && entry.severity) ?? null;

/** Repository name from the target's path: its last directory name. */
export function nameOf(target: string): string {
  return target.split(/[\\/]/).filter(Boolean).pop() ?? "target";
}
/** Coverage unit id in the Factory format: `repo/<name>`, lower case, safe characters only. */
export function unitOf(name: string): string {
  return `repo/${name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "target"}`;
}

/* ================================================================================================ */
/* Reach                                                                                            */
/* ================================================================================================ */

/** How far a finding is from the outside: the `reach` field of `findings.json`. */
export interface ReachView {
  /**
   * - `entry-point`: a function something outside the code calls (a package export, a route
   *   handler, a server action) calls down to this use, within 6 calls.
   * - `test-only`: the use is in test code, or the only caller roots found are tests.
   * - `called`: the function around the use has callers, and none of them within 6 calls is an
   *   entry point the analysis knows.
   * - `no-callers`: the call graph has no caller for the function around the use (dead code, or a
   *   call the analysis cannot see: dynamic dispatch, a convention-based framework).
   * - `top-level`: the use runs when its module loads.
   * - `not-computed`: no call-graph reach for this kind of finding (such as command lines) or the
   *   lookup failed (`error` says why).
   */
  status: "entry-point" | "test-only" | "called" | "no-callers" | "top-level" | "not-computed";
  /** One sentence for people. */
  summary: string;
  /** The function around the use. */
  function: string | null;
  /** Functions found calling it, directly or not (up to 6 calls away). */
  callers: number;
  /** Entry points (or test roots for `test-only`) in reach, nearest first. */
  entries: { reason: string[]; chain: (Loc & { name: string; callSite: Loc | null })[] }[];
  error?: string;
}

const at = (place: Loc | null | undefined) => (place ? `${place.file}:${place.line}` : "?");

/** A chain as text: `GET /release → serveRelease (src/route.ts:5) → signRelease (src/signer.ts:5)`. */
export function chainText(entry: ReachView["entries"][number]): string {
  return [entry.reason.join(", "), ...entry.chain.map((link) => `${link.name} (${at(link)})`)].join(" → ");
}

function testOnlyReach(fn: string | null, callers = 0, entries: ReachView["entries"] = [], atTestSite = false): ReachView {
  const first = entries[0];
  const summary = atTestSite ? "This use is in test code." : "Only test callers were found; no non-test entry point was found.";
  return { status: "test-only", summary: first ? `${summary} ${chainText(first)}.` : summary, function: fn, callers, entries };
}

/** The reach of one finding from its observation (`use.reach`), or why there is none. */
export function reachView(use: any, kind: "js" | "rust" | "command", file: string = use?.file ?? ""): ReachView {
  const none = (summary: string, extra: Partial<ReachView> = {}): ReachView => ({ status: "not-computed", summary, function: null, callers: 0, entries: [], ...extra });
  if (kind === "command") return none("Not computed: a command line in a script or CI file, not a function call.");
  const reach = use?.reach;
  const atTestSite = isTestPath(file) || use?.testContext === true;
  if (atTestSite && reach?.status !== "test-only") {
    const fn = reach?.from ?? use?.inFunction;
    return testOnlyReach(fn && fn !== "<module>" ? fn : null, Math.max(0, (reach?.functions?.length ?? 0) - 1), [], true);
  }
  if (!reach) return none("Not computed for this finding.", { function: kind === "rust" && use?.inFunction !== "<module>" ? use?.inFunction ?? null : null });
  const fn: string | null = reach.from ?? null;
  if (reach.status === "unknown") return none(`Not computed: reach is unknown${fn && fn !== "<module>" ? ` (the use is in \`${fn}\`)` : ""}.`, { function: fn && fn !== "<module>" ? fn : null });
  const functions: any[] = reach.functions ?? [];
  const callers = Math.max(0, functions.length - 1);
  const entries: ReachView["entries"] = (reach.entries ?? []).map((entry: any) => ({ reason: [...(entry.reason ?? [])], chain: (entry.chain ?? []).map((link: any) => ({ file: link.file, line: link.line, name: link.name, callSite: link.callSite ?? null })) }));
  if (reach.status === "test-only") return testOnlyReach(fn, callers, entries, atTestSite);
  if (String(reach.status).startsWith("error")) return none(`Not computed: the call-graph lookup failed (${String(reach.status).replace(/^error:\s*/, "").slice(0, 120)}).`, { function: fn, error: String(reach.status) });
  if (reach.status === "top-level") return { status: "top-level", summary: kind === "rust" ? "Outside a Rust function, such as in an initializer." : "Runs when its module loads (top level of the file).", function: null, callers: 0, entries: [] };
  if (entries.length) {
    const first = entries[0]!;
    const more = entries.length > 1 ? ` (${entries.length - 1} more entry point${entries.length > 2 ? "s" : ""})` : "";
    const hops = first.chain.length - 1;
    return { status: "entry-point", summary: `Reachable from ${first.reason.join(", ")}${hops > 0 ? `, ${hops} call${hops > 1 ? "s" : ""} away` : " (the entry point itself)"}: ${chainText(first)}${more}.`, function: fn, callers, entries };
  }
  if (callers > 0) return { status: "called", summary: `\`${fn}\` has ${callers} caller${callers > 1 ? "s" : ""} within 6 calls; none is an entry point the analysis knows (package export, route handler, server action).`, function: fn, callers, entries };
  return { status: "no-callers", summary: `No caller of \`${fn}\` was found: dead code, or called in a way the call graph does not see (dynamic dispatch, a framework convention, another package).`, function: fn, callers: 0, entries };
}

const REACH_LABEL: Record<ReachView["status"], string> = { "entry-point": "entry point", "test-only": "test only", called: "called internally", "no-callers": "no callers found", "top-level": "module load", "not-computed": "not computed" };
const VERDICT_LABEL = { confirmed: "confirmed", needs_validation: "needs validation", rejected: "rejected" } as const;

/* ================================================================================================ */
/* Local wrappers: a function of the repository around a modeled crypto call                        */
/* ================================================================================================ */

/** One function in a wrapper chain, outermost first. */
export interface WrapperLink {
  name: string;
  file: string;
  line: number;
}

export type WrapperScope = "quantum-vulnerable" | "symmetric-safe" | "unknown";

/** A call site of a local wrapper, linked to the library call inside. JSON, no syntax nodes. */
export interface WrapperSite {
  file: string;
  line: number;
  /** Outermost wrapper first, then the one that contains the library call. At most 2. */
  chain: WrapperLink[];
  inner: { file: string; line: number; api: string };
  scope: WrapperScope;
  /** Reach from the function containing this invocation, not from the wrapper implementation. */
  reach?: Reach;
  /** A successful return from this wrapper requires awaited verification. */
  validation?: true;
  /** Kind proven from the key resolver's result, not the signature algorithm. */
  keyKind?: "asymmetric" | "unknown";
  /** The caller supplies an algorithm input; the implementation may reflect a different caller. */
  algorithmForwarded?: true;
  /** Algorithm resolved from a literal or constant at this call site, or null to keep the inner call's family. */
  resolved: { family: string; algorithm: string | null; parameters: string | null; key_bits: number | null } | null;
}

/** How a finding relates to a local wrapper. Absent on findings that are not part of one. */
export interface WrapperView {
  /**
   * - `call-site`: this finding is a call to the wrapper. Counted.
   * - `implementation`: the library call inside the wrapper. Not counted when call sites were found.
   */
  role: "call-site" | "implementation";
  /** `via wrapper X at file:line` for a call site. */
  via: string;
  chain: WrapperLink[];
  inner: { file: string; line: number; api: string };
  keyKind?: WrapperSite["keyKind"];
}

/** `via wrapper sign at lib/jwt.js:4`. */
export function viaText(chain: readonly WrapperLink[]): string {
  const first = chain[0];
  return first ? `via wrapper ${first.name} at ${first.file}:${first.line}` : "via wrapper";
}

const WRAPPER_DEPTH = 2;

/* ================================================================================================ */
/* The view: one record per finding, for the report files                                           */
/* ================================================================================================ */

/** One finding as the report files show it. */
export interface ViewFinding {
  fingerprint: string;
  verdict: "confirmed" | "needs_validation" | "rejected";
  title: string;
  file: string;
  line: number;
  column?: number;
  /** Zero-based byte offset in the original source, when available. */
  offset?: number;
  kind: "js" | "rust" | "command";
  language: string;
  api: string;
  operation: string | null;
  callee: string | null;
  asset: { family: string; algorithm: string | null; parameters: string | null; key_bits: number | null; function: string; protocol: string | null; quantum_status: string };
  /** What the code itself fixes. */
  code_fixes: { algorithm: boolean; key_bits: boolean };
  /** Proposed `confirmable` by the scan: only a review entry is missing for `confirmed`. */
  codeDetermined: boolean;
  kms: boolean;
  blockers: string[];
  validation_plan: string[];
  reason: string | null;
  severity: string | null;
  /**
   * `code`: read in source. `command`: an openssl, ssh-keygen, cosign or signing-action line in a
   * script, Dockerfile, Makefile or CI step, or a Sprig call in a Helm template. Nothing was
   * observed on a running system.
   */
  evidence_level: "code" | "command";
  /** The review file's entry that confirmed this finding (as in 1.0.x), else null. */
  review: Record<string, unknown> | null;
  /** How the call was resolved: the evidence, in order. */
  how: (Loc & { what: string })[];
  reach: ReachView;
  related: string[];
  /** Set when this finding is a call to a local wrapper, or the library call that wrapper contains. */
  wrapper: WrapperView | null;
}

/** The findings of `finalize`, joined back to their observations for the report. */
export function viewFindings(output: any, findings: any[], sites: FindingSites, overlay: ReviewOverlay = { reviewer: null, entries: [] }): ViewFinding[] {
  const observations = { js: output.observations.uses, rust: output.observations.rustUses, command: output.observations.commands };
  return findings.map((record): ViewFinding => {
    const first = record.evidence?.[0] ?? {};
    const kindHint: ViewFinding["kind"] = first.kind === "config" ? "command" : /\.rs$/.test(first.ref ?? "") ? "rust" : "js";
    const site = sites[record.fingerprint];
    const kind = site?.kind ?? kindHint;
    const observation = site && observations[kind]?.[site.index];
    const item = observation?.file === first.ref && observation?.line === first.line ? observation : {};
    const asset = record.asset ?? {};
    const algorithm = item.algorithm ?? null;
    const keyBits = item.key_bits ?? asset.key_bits ?? null;
    return {
      fingerprint: record.fingerprint,
      verdict: record.verdict,
      title: record.title,
      file: first.ref,
      line: first.line,
      ...(typeof item.column === "number" ? { column: item.column } : {}),
      ...(typeof item.offset === "number" ? { offset: item.offset } : {}),
      kind,
      language: kind === "command" ? "command line" : kind === "rust" ? "Rust" : /\.py$/.test(first.ref ?? "") ? "Python" : /\.svelte$/i.test(first.ref ?? "") ? "Svelte" : /\.vue$/i.test(first.ref ?? "") ? "Vue" : /\.tsx$/.test(first.ref) ? "TSX" : /\.[cm]?ts$/.test(first.ref) ? "TypeScript" : "JavaScript",
      api: item.api ?? "",
      operation: item.operation ?? null,
      callee: item.callee ?? item.what ?? null,
      asset: {
        family: asset.family ?? item.family ?? "unknown",
        algorithm: record.verdict === "rejected" ? null : algorithm === null ? null : asset.algorithm ?? algorithm,
        parameters: asset.parameters ?? item.parameters ?? null,
        key_bits: typeof keyBits === "number" ? keyBits : null,
        function: asset.function ?? item.function ?? "other",
        protocol: asset.protocol ?? item.protocol ?? null,
        quantum_status: asset.quantum_status ?? "unknown",
      },
      code_fixes: { algorithm: algorithm !== null, key_bits: typeof item.key_bits === "number" },
      codeDetermined: item.proposed === "confirmable",
      kms: /^KMS/.test(asset.protocol ?? item.protocol ?? ""),
      blockers: record.blockers ?? [],
      validation_plan: record.validation_plan ?? [],
      reason: record.reason ?? null,
      severity: record.severity?.level ?? null,
      evidence_level: item.evidence_level === "command" ? "command" : "code",
      review: record.verdict === "confirmed" ? reviewAt(overlay, output.scope.unit, first.ref, first.line) : null,
      how: (record.evidence ?? []).map((evidence: any) => ({ file: evidence.repository ? `${evidence.repository}:${evidence.ref}` : evidence.ref, line: evidence.line ?? 0, what: evidence.description })),
      reach: record.verdict === "rejected" ? { status: "not-computed", summary: "Not computed: not cryptography.", function: null, callers: 0, entries: [] } : reachView(item, kind, first.ref),
      related: record.related ?? [],
      wrapper: null,
    };
  });
}

const langOf = (file: string) => (/\.tsx$/.test(file) ? "TSX" : /\.[cm]?ts$/.test(file) ? "TypeScript" : "JavaScript");

/** Findings the summary counts. The library call inside a wrapper is not counted again once its call sites are. */
export function countedFindings(view: readonly ViewFinding[]): ViewFinding[] {
  return view.filter((finding) => finding.wrapper?.role !== "implementation");
}

/**
 * Call sites of local wrappers, as findings linked to the library call inside. The library call
 * stays in the list (so the link has a target) but is marked `implementation` and left out of
 * summary counts. Chain depth is capped at 2. Distinct sink APIs on a line stay distinct.
 */
export function applyWrappers(view: readonly ViewFinding[], sites: readonly WrapperSite[], review?: { overlay: ReviewOverlay; unit: string }): ViewFinding[] {
  const capped = sites
    .map((site) => ({ ...site, chain: site.chain.slice(0, WRAPPER_DEPTH) }))
    .filter((site) => site.chain.length > 0 && site.scope !== "symmetric-safe");
  const deduped: WrapperSite[] = [];
  const seen = new Set<string>();
  const innerId = ({ file, line, api }: WrapperSite["inner"]) => JSON.stringify([file, line, api]);
  const namesByInner = new Map<string, Set<string>>();
  for (const site of capped) {
    const id = innerId(site.inner);
    const key = JSON.stringify([site.file, site.line, id]);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(site);
    const names = namesByInner.get(id) ?? new Set<string>();
    names.add(site.chain[0]!.name);
    namesByInner.set(id, names);
  }
  const byInner = new Map<string, ViewFinding>();
  const marked = view.map((finding): ViewFinding => {
    const id = innerId(finding);
    const names = namesByInner.get(id);
    if (finding.verdict === "rejected" || !names) return finding;
    if (!byInner.has(id)) byInner.set(id, finding);
    return {
      ...finding,
      wrapper: {
        role: "implementation",
        via: `implementation of ${[...names].sort().join(", ")}; call sites are reported separately`,
        chain: [],
        inner: { file: finding.file, line: finding.line, api: finding.api },
      },
    };
  });
  // Keep existing fingerprints for unique locations and disambiguate collisions in API order.
  const fingerprints = new Map<string, number>();
  const added = deduped.sort((a, b) => a.inner.api.localeCompare(b.inner.api)).map((site): ViewFinding => {
    const inner = byInner.get(innerId(site.inner));
    const base = `wrapper:${site.file}:${site.line}:${site.inner.file}:${site.inner.line}`.replace(/[^A-Za-z0-9._:/@+-]/g, "-");
    const index = (fingerprints.get(base) ?? 0) + 1;
    fingerprints.set(base, index);
    const via = viaText(site.chain);
    // A forwarded algorithm or a key resolver is evaluated at this invocation.
    // Gaps in that evidence must not be filled by the shared implementation.
    const inherited = site.keyKind || site.algorithmForwarded ? undefined : inner?.asset;
    const resolved = site.resolved ?? inherited;
    const asset = {
      family: resolved?.family ?? "unknown",
      algorithm: resolved?.algorithm ?? null,
      parameters: resolved?.parameters ?? null,
      key_bits: resolved?.key_bits ?? null,
      function: inner?.asset.function ?? "other",
      protocol: inner?.asset.protocol ?? null,
      quantum_status: site.scope === "quantum-vulnerable" ? "vulnerable" : inherited?.quantum_status ?? "unknown",
    };
    const missing = [
      asset.algorithm === null ? "algorithm" : asset.family === "unknown" ? "algorithm family" : null,
      asset.key_bits === null ? "key size" : null,
    ].filter(Boolean).join(" and ");
    const codeDetermined = !missing;
    // Rate this invocation only. The review of another invocation or the implementation
    // does not confirm it, and review cannot replace missing algorithm/key-size evidence.
    const entry = codeDetermined && review ? reviewAt(review.overlay, review.unit, site.file, site.line) : null;
    const rated = entry?.asset;
    const finalAsset = rated ? {
      family: rated.family ?? asset.family,
      algorithm: rated.algorithm ?? asset.algorithm,
      parameters: rated.parameters ?? asset.parameters,
      key_bits: asset.key_bits,
      function: rated.function ?? asset.function,
      protocol: rated.protocol ?? asset.protocol,
      quantum_status: rated.quantum_status ?? asset.quantum_status,
    } : asset;
    const where = `${site.file}:${site.line}`;
    // Keep the callee resolution, but not the implementation's key/algorithm
    // evidence when it doesn't establish this invocation's asset.
    const innerHow = !codeDetermined || site.resolved || site.algorithmForwarded || site.keyKind ? inner?.how.slice(0, 1) : inner?.how;
    return {
      fingerprint: index === 1 ? base : `${base}:${index}`,
      verdict: entry ? "confirmed" : "needs_validation",
      title: entry?.title || `${asset.algorithm ?? site.inner.api} at ${where} ${via}`,
      file: site.file,
      line: site.line,
      kind: "js",
      language: langOf(site.file),
      api: site.inner.api,
      operation: inner?.operation ?? null,
      callee: site.chain[0]!.name,
      asset: finalAsset,
      code_fixes: { algorithm: asset.algorithm !== null, key_bits: typeof asset.key_bits === "number" },
      codeDetermined,
      kms: /^KMS/.test(finalAsset.protocol ?? ""),
      blockers: entry ? [] : codeDetermined ? ["severity, exposure and blast radius are not rated for this call site"] :
        [`not established at this call site: ${missing}`],
      validation_plan: entry ? [] : codeDetermined ? ["Rate severity, exposure and blast radius; add a review entry for this call site"] :
        [`Trace the inputs to this call site to establish ${missing}; use only public key or certificate metadata, never private key material.`],
      reason: null,
      severity: entry?.severity?.level ?? null,
      evidence_level: "code",
      review: entry,
      how: [
        { file: site.file, line: site.line, what: `${via} (${site.chain.map((link) => `${link.name} at ${link.file}:${link.line}`).join(" → ")})` },
        ...(site.validation ? [{ file: site.file, line: site.line, what: "successful wrapper completion requires verification; rejection propagates here" }] : []),
        ...(site.keyKind ? [{ file: site.file, line: site.line, what: `key resolver: ${site.keyKind} key kind` }] : []),
        { file: site.inner.file, line: site.inner.line, what: `library call ${site.inner.api}` },
        ...(innerHow ?? []),
        ...(site.resolved?.algorithm ? [{
          file: site.file, line: site.line,
          what: `algorithm resolved for this call: ${site.resolved.algorithm}${site.resolved.key_bits === null ? "" : ` (${site.resolved.key_bits} bits)`}`,
        }] : []),
      ],
      reach: reachView(site, "js"),
      related: inner ? [inner.fingerprint] : [],
      wrapper: { role: "call-site", via, chain: site.chain, inner: site.inner, ...(site.keyKind ? { keyKind: site.keyKind } : {}) },
    };
  });
  return [...marked, ...added].sort((a, b) => (a.file === b.file ? a.line - b.line || a.fingerprint.localeCompare(b.fingerprint) : a.file < b.file ? -1 : 1));
}

/* ================================================================================================ */
/* Summary counts                                                                                   */
/* ================================================================================================ */

const countBy = <T,>(items: readonly T[], key: (item: T) => string): Record<string, number> => {
  const map: Record<string, number> = {};
  for (const item of items) map[key(item)] = (map[key(item)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
};

/** Candidate patterns the report lists in their own sections, not as candidate lines. */
const LISTED_APART = new Set(["crypto-library", "private-key-material", "post-quantum"]);
const byPlace = (a: Loc, b: Loc) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1);

/** A crypto library named in a dependency manifest (1.0.x `dependencies`). Lock files only give the name. */
export interface Dependency {
  file: string;
  line: number;
  ecosystem: string;
  library: string;
  lockFile: boolean;
}

/** Crypto libraries in dependency manifests: the scanner's `crypto-library` candidates. */
export function dependenciesOf(output: any): Dependency[] {
  return (output.inventory.candidates ?? [])
    .filter((candidate: any) => candidate.pattern === "crypto-library")
    .map((candidate: any) => ({ file: candidate.file, line: candidate.line, ecosystem: candidate.ecosystem ?? "unknown", library: candidate.library ?? "unknown", lockFile: /lock|\.sum$|shrinkwrap/.test(candidate.file.split("/").pop() ?? "") }))
    .sort(byPlace);
}

/** Private key blocks inside files not named like keys: location only, the block is never read. */
export function privateKeyBlocksOf(output: any): Loc[] {
  return (output.inventory.candidates ?? []).filter((candidate: any) => candidate.pattern === "private-key-material").map((candidate: any) => ({ file: candidate.file, line: candidate.line })).sort(byPlace);
}

/** Lines naming a post-quantum algorithm or library (ML-KEM, ML-DSA, liboqs, ...): text match, not verified. */
export function postQuantumOf(output: any): Loc[] {
  return (output.inventory.candidates ?? []).filter((candidate: any) => candidate.pattern === "post-quantum").map((candidate: any) => ({ file: candidate.file, line: candidate.line })).sort(byPlace);
}

/** Candidate lines that no observation explains: places to read, not findings. Dependencies, private key blocks and post-quantum lines have their own lists. */
export function unclassifiedCandidates(output: any): { pattern: string; family: string; file: string; line: number }[] {
  const explained = new Set<string>();
  const add = (item: Loc) => explained.add(`${item.file}:${item.line}`);
  (output.observations.uses ?? []).forEach(add);
  (output.observations.rustUses ?? []).forEach(add);
  (output.observations.commands ?? []).forEach(add);
  (output.observations.rustImports ?? []).forEach(add);
  (output.headers ?? []).forEach(add);
  return (output.inventory.candidates ?? []).filter((candidate: any) => !LISTED_APART.has(candidate.pattern) && !explained.has(`${candidate.file}:${candidate.line}`));
}

/** One row of the per-language coverage table (1.0.1's table, for what this workflow actually runs). */
export interface LanguageRow {
  language: string;
  coverage: "semantic" | "syntactic" | "config" | "not covered" | "not read";
  files: number;
  read: number;
  semantic: number;
  candidates: number;
}

/** The counts the report, the summary and the run's output share. */
export function summaryOf(output: any, view: ViewFinding[], review: { source: string | null; entries: number; ignored: number; error: string | null }) {
  const counted = countedFindings(view);
  const live = counted.filter((finding) => finding.verdict !== "rejected");
  const wrapperSites = view.filter((finding) => finding.wrapper?.role === "call-site").length;
  return {
    findings: { confirmed: counted.filter((f) => f.verdict === "confirmed").length, needs_validation: counted.filter((f) => f.verdict === "needs_validation").length, rejected: counted.filter((f) => f.verdict === "rejected").length },
    codeDetermined: live.filter((f) => f.codeDetermined && !f.kms).length,
    byFamily: countBy(live, (f) => f.asset.family),
    reach: { entryPoint: live.filter((f) => f.reach.status === "entry-point").length, testOnly: live.filter((f) => f.reach.status === "test-only").length, called: live.filter((f) => f.reach.status === "called").length, noCallers: live.filter((f) => f.reach.status === "no-callers").length, topLevel: live.filter((f) => f.reach.status === "top-level").length, notComputed: live.filter((f) => f.reach.status === "not-computed").length },
    candidates: (output.inventory.candidates ?? []).length,
    unclassifiedCandidates: unclassifiedCandidates(output).length,
    lookalikes: (output.observations.lookalikes ?? []).length,
    markers: (output.observations.markers ?? []).length,
    keyAndSecretFiles: (output.inventory.secretFilesNotOpened ?? []).length,
    dependencies: dependenciesOf(output).length,
    privateKeyBlocks: privateKeyBlocksOf(output).length,
    postQuantum: postQuantumOf(output).length,
    notModeledImports: (output.coverage.models?.notModeled ?? []).length,
    notCovered: (output.coverage.notCovered ?? []).map((language: any) => language.language),
    /** Call sites of the repository's own wrappers. The library call inside is not counted again. */
    wrapperSites,
    languages: (output.coverage.languages ?? []) as LanguageRow[],
    review,
  };
}
export type Summary = ReturnType<typeof summaryOf>;

/** Extensions this workflow classifies, and how far it goes. Rust and JS/TS are semantic unless that pass is off. */
const COVERAGE_OF: Record<string, { language: string; coverage: LanguageRow["coverage"] }> = {
  ts: { language: "TypeScript", coverage: "semantic" }, mts: { language: "TypeScript", coverage: "semantic" }, cts: { language: "TypeScript", coverage: "semantic" },
  tsx: { language: "TSX", coverage: "semantic" },
  js: { language: "JavaScript", coverage: "semantic" }, cjs: { language: "JavaScript", coverage: "semantic" }, mjs: { language: "JavaScript", coverage: "semantic" },
  jsx: { language: "JSX", coverage: "not covered" },
  rs: { language: "Rust", coverage: "semantic" },
  py: { language: "Python", coverage: "semantic" },
  go: { language: "Go", coverage: "not covered" }, java: { language: "Java", coverage: "not covered" },
  kt: { language: "Kotlin", coverage: "not covered" }, rb: { language: "Ruby", coverage: "not covered" }, php: { language: "PHP", coverage: "not covered" },
  cs: { language: "C#", coverage: "not covered" }, swift: { language: "Swift", coverage: "not covered" }, scala: { language: "Scala", coverage: "not covered" },
  json: { language: "JSON", coverage: "config" }, yaml: { language: "YAML", coverage: "config" }, yml: { language: "YAML", coverage: "config" },
  toml: { language: "TOML", coverage: "config" }, xml: { language: "XML", coverage: "config" }, tf: { language: "Terraform", coverage: "config" },
  sh: { language: "shell", coverage: "config" }, bash: { language: "shell", coverage: "config" }, md: { language: "Markdown", coverage: "config" },
  tpl: { language: "template", coverage: "config" },
  c: { language: "C", coverage: "not read" }, h: { language: "C/C++ header", coverage: "not read" }, cc: { language: "C++", coverage: "not read" },
  cpp: { language: "C++", coverage: "not read" }, hpp: { language: "C++", coverage: "not read" }, svelte: { language: "Svelte", coverage: "syntactic" }, vue: { language: "Vue", coverage: "syntactic" },
};
const COVERAGE_ORDER: LanguageRow["coverage"][] = ["semantic", "syntactic", "config", "not covered", "not read"];
const extOf = (file: string) => (/\.([A-Za-z0-9]+)$/.exec(file.split("/").pop() ?? "")?.[1] ?? "").toLowerCase();

/**
 * Per-language coverage from the file listing. `read` is files the candidate scan opened.
 * `semantic` is files a semantic pass returned, `syntactic` is JS/TS files the syntax-only pass read.
 * `jsSemantic` / `rustSemantic` / `pythonSemantic`
 * false (or omitted, for Python) turns that language's row into "not covered" (the pass was not run).
 * Svelte and Vue are `syntactic`: their script blocks are parsed, and they are not in the semantic index.
 */
export function languageCoverage(input: {
  files: readonly string[];
  read: readonly string[];
  semantic: readonly string[];
  syntactic?: readonly string[];
  candidates: readonly { file: string }[];
  jsSemantic?: boolean;
  rustSemantic?: boolean;
  /** The Python pass ran. Omitted means it did not: `.py` stays "not covered". */
  pythonSemantic?: boolean;
}): LanguageRow[] {
  const read = new Set(input.read);
  const semantic = new Set(input.semantic);
  const syntactic = new Set(input.syntactic);
  const candidates = new Map<string, number>();
  for (const item of input.candidates) candidates.set(item.file, (candidates.get(item.file) ?? 0) + 1);
  const rows = new Map<string, LanguageRow>();
  for (const file of input.files) {
    const known = COVERAGE_OF[extOf(file)];
    if (!known) continue;
    let coverage = known.coverage;
    if (known.language === "Python" && input.pythonSemantic !== true) coverage = "not covered";
    if (coverage === "semantic" && known.language === "Rust" && input.rustSemantic === false) coverage = "not covered";
    if (coverage === "semantic" && known.language !== "Rust" && known.language !== "Python" && input.jsSemantic === false) coverage = "not covered";
    if (syntactic.has(file)) coverage = "syntactic";
    const key = `${known.language}|${coverage}`;
    const row = rows.get(key) ?? { language: known.language, coverage, files: 0, read: 0, semantic: 0, candidates: 0 };
    row.files += 1;
    if (read.has(file)) row.read += 1;
    if (semantic.has(file)) row.semantic += 1;
    row.candidates += candidates.get(file) ?? 0;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => (a.coverage === b.coverage ? (a.language < b.language ? -1 : 1) : COVERAGE_ORDER.indexOf(a.coverage) - COVERAGE_ORDER.indexOf(b.coverage)));
}

/**
 * Whether a `.gitignore` hides `path`. Last matching line wins, including `!` negations.
 * Enough for the 1.0.1 case (`pqc-report/`, `pqc-report/**`, a `*` that covers it): a later run
 * cannot rewrite a report file the walker does not see.
 */
export function gitignoreHides(gitignore: string, path: string): boolean {
  const target = path.replace(/^\.\//, "").replace(/\/$/, "");
  let hidden = false;
  for (const raw of gitignore.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const negated = line.startsWith("!");
    const pattern = (negated ? line.slice(1) : line).trim().replace(/^\//, "");
    if (!pattern || pattern.startsWith("!")) continue;
    if (gitignoreMatch(pattern, target)) hidden = !negated;
  }
  return hidden;
}

/** A gitignore pattern against a repo-relative path. Directory patterns (`pqc-report/`) cover the tree. */
function gitignoreMatch(pattern: string, path: string): boolean {
  const dir = pattern.endsWith("/");
  const body = pattern.replace(/\/+$/, "").replace(/^\.\//, "");
  if (!body) return false;
  const asRegex = (text: string) => text.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "§").replace(/\*/g, "[^/]*").replace(/§/g, ".*").replace(/\?/g, "[^/]");
  const re = new RegExp(`^${asRegex(body)}$`);
  if (re.test(path)) return true;
  if (dir || !pattern.includes("*")) {
    const prefix = body.replace(/\/\*\*$/, "");
    if (path === prefix || path.startsWith(`${prefix}/`)) return true;
  }
  if (pattern.includes("**") && new RegExp(`^${asRegex(body)}(/|$)`).test(path)) return true;
  return false;
}

/**
 * Report files that already exist, differ from what this run would write, and the file walker
 * cannot see. That is the 1.0.1 `.gitignore` case: a later run cannot replace them.
 */
export function staleReportFiles(input: { wanted: Record<string, string>; onDisk: Record<string, string | null>; visible: readonly string[] }): string[] {
  const seen = new Set(input.visible);
  return Object.keys(input.wanted).filter((path) => {
    const disk = input.onDisk[path];
    return disk != null && disk !== input.wanted[path] && !seen.has(path);
  }).sort();
}

/** The 1.0.1 message: take `pqc-report/` out of `.gitignore`, or delete it, and run again. */
export function gitignoreFailMessage(paths: readonly string[]): string {
  return `could not update ${paths.join(", ")}: is ${REPORT_DIR}/ in your .gitignore? A workflow cannot rewrite files .gitignore hides: take it out of .gitignore, or delete ${REPORT_DIR}/, and run again`;
}

/* ================================================================================================ */
/* REPORT.md                                                                                        */
/* ================================================================================================ */

const groupByFile = <T extends Loc>(items: readonly T[]): [string, T[]][] => {
  const map = new Map<string, T[]>();
  for (const item of items) map.set(item.file, [...(map.get(item.file) ?? []), item]);
  return [...map.entries()];
};
const md = (text: unknown) => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The readable markdown report. */
export function renderMarkdown(input: { output: any; view: ViewFinding[]; summary: Summary; ledger: any[]; asOf: string | null }): string {
  const { output, view, summary: s, asOf } = input;
  const live = countedFindings(view).filter((f) => f.verdict !== "rejected");
  const L: string[] = [];
  L.push(`# Public-key crypto audit: ${output.scope.name}`, "");
  L.push(`Read-only audit by the \`@codemod/pqc-audit\` workflow on Codemod 2.1, based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT). Code and configuration in this repository only: nothing was observed on a running system, no key material was read, and this is not a certification.${asOf ? ` As of ${asOf}.` : ""}`, "");
  L.push("## Summary", "", "| | count |", "|---|---|");
  L.push(`| Findings: confirmed | ${s.findings.confirmed} |`, `| Findings: needs validation | ${s.findings.needs_validation} |`, `| of which the code fixes algorithm and key size | ${s.codeDetermined} |`);
  L.push(`| Reachable from an entry point | ${s.reach.entryPoint} |`, `| Test only | ${s.reach.testOnly} |`, `| Called only inside the code (no entry point within 6 calls) | ${s.reach.called} |`, `| No callers found | ${s.reach.noCallers} |`, `| Outside a function | ${s.reach.topLevel} |`, `| Reach not computed | ${s.reach.notComputed} |`);
  L.push(`| Rejected (looked like crypto, resolved to repository code) | ${s.findings.rejected} |`, `| Candidate lines not classified (text match, not verified) | ${s.unclassifiedCandidates} |`);
  L.push(`| Lookalikes listed (not resolved) | ${s.lookalikes} |`, `| Algorithm identifiers outside a classified call | ${s.markers} |`, `| Imports of libraries no model covers | ${s.notModeledImports} |`, `| Crypto libraries in manifests | ${s.dependencies} |`, `| Post-quantum identifiers (text match, not verified) | ${s.postQuantum} |`, `| Key and secret files (by name only) | ${s.keyAndSecretFiles} |`);
  L.push("", `By family: ${Object.entries(s.byFamily).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}.`, "");
  if (s.wrapperSites) L.push(`${s.wrapperSites} of the findings ${s.wrapperSites === 1 ? "is a call" : "are calls"} to a function of this repository that wraps a modeled crypto API. The library call inside is not counted again.`, "");
  if (s.review.source) L.push(`Review file: \`${s.review.source}\`${s.review.error ? ` (${s.review.error})` : `, ${s.review.entries} entr${s.review.entries === 1 ? "y" : "ies"} with a severity${s.review.ignored ? `; ${s.review.ignored} without a severity, ignored (only a rated entry confirms a finding)` : ""}`}.`, "");

  L.push("## Findings", "");
  if (!live.length) L.push("No public-key use was found by the semantic checks. Read the candidate lines and coverage below before concluding anything.", "");
  else {
    L.push("| Verdict | Where | Library / API | Operation | Family | Algorithm | Key bits | Code fixes | Reach | Severity |", "|---|---|---|---|---|---|---|---|---|---|");
    for (const f of live) L.push(`| ${VERDICT_LABEL[f.verdict]} | ${md(f.file)}:${f.line} | ${md(f.api)} | ${md(f.operation ?? "-")} | ${f.asset.family} | ${md(f.asset.algorithm ?? "-")} | ${f.asset.key_bits ?? "-"} | ${f.code_fixes.algorithm ? "alg" : "-"}${f.code_fixes.key_bits ? "+size" : ""} | ${REACH_LABEL[f.reach.status]} | ${f.severity ?? "-"} |`);
    L.push("");
    const open = live.filter((f) => f.verdict === "needs_validation");
    if (open.length) {
      L.push("### Why each finding is not confirmed", "");
      for (const f of open) L.push(`- ${f.file}:${f.line} (${f.api}): ${f.blockers.join("; ")}. Next: ${f.validation_plan[0] ?? "-"}`);
      L.push("");
    }
    L.push("### Reach: how each finding is reached from outside the code", "");
    for (const f of live) {
      L.push(`- ${f.file}:${f.line} (${f.api}): **${REACH_LABEL[f.reach.status]}**. ${f.reach.summary}`);
      for (const entry of f.reach.entries.slice(1)) L.push(`  - also: ${chainText(entry)}`);
    }
    L.push("");
    L.push("### How each call was resolved", "");
    for (const f of live) L.push(`- ${f.file}:${f.line} \`${md(f.callee ?? f.api)}\`: ${f.how.map((h) => `${h.what} (${h.file}:${h.line})`).join(" → ")}`);
    L.push("");
    const wrapped = live.filter((f) => f.wrapper?.role === "call-site");
    if (wrapped.length) {
      L.push("### Wrapper chain", "", "A call to a function of this repository that forwards an argument to a modeled crypto API. The library call inside is not counted again.", "");
      for (const f of wrapped) {
        const chain = f.wrapper!.chain.map((link) => `${link.name} (${link.file}:${link.line})`).join(" → ");
        L.push(`- ${f.file}:${f.line} ${f.wrapper!.via}: ${chain} → ${f.wrapper!.inner.api} (${f.wrapper!.inner.file}:${f.wrapper!.inner.line})`);
      }
      L.push("");
    }
  }
  const implementations = view.filter((f) => f.wrapper?.role === "implementation");
  if (implementations.length) {
    L.push("## Wrapper implementations (not counted)", "", "The library call inside a wrapper. Its call sites are the findings above; this line is not added to the counts.", "");
    for (const f of implementations) L.push(`- ${f.file}:${f.line} \`${md(f.api)}\`: ${f.wrapper!.via}`);
    L.push("");
  }
  const rejected = view.filter((f) => f.verdict === "rejected");
  L.push("## Rejected", "");
  if (!rejected.length) L.push("None.");
  for (const f of rejected) L.push(`- ${f.file}:${f.line}: ${f.reason}`);
  L.push("");

  L.push("## Candidate lines, not verified", "", "Lines the upstream scanner's patterns match that no semantic check explains: config, prose, languages without a semantic pass. Each is a place to read; none is a finding.", "");
  const unclassified = groupByFile(unclassifiedCandidates(output));
  if (!unclassified.length) L.push("None.");
  for (const [file, items] of unclassified) L.push(`- ${file}: ${items.map((c) => `${c.line} (${c.pattern}${c.family !== "unknown" ? `, ${c.family}` : ""})`).join(", ")}`);
  L.push("");

  L.push("## Listed for a human", "");
  L.push(`Lookalikes (named like crypto, not resolved): ${output.observations.lookalikes.length ? "" : "none."}`);
  for (const [file, items] of groupByFile(output.observations.lookalikes as any[])) L.push(`- ${file}: ${items.map((x: any) => `${x.line} \`${x.name}\` (${x.reason})`).join("; ")}`);
  L.push("", `Algorithm identifiers outside a classified call: ${output.observations.markers.length ? "" : "none."}`);
  for (const [file, items] of groupByFile(output.observations.markers as any[])) L.push(`- ${file}: ${items.map((x: any) => `${x.line} "${x.value}"`).join(", ")}`);
  const models = output.coverage.models ?? { used: [], notModeled: [], notInApiTable: [] };
  L.push("", `Imports of libraries no model covers: ${models.notModeled.length ? "" : "none."}`);
  for (const entry of models.notModeled) L.push(`- ${entry.module}: ${entry.files} file(s), e.g. ${entry.sample.map(at).join(", ")}`);
  L.push("", `Calls into a modeled library that no fact covers: ${models.notInApiTable.length ? "" : "none."}`);
  for (const entry of models.notInApiTable) L.push(`- ${entry.api}: ${entry.count}×, e.g. ${entry.sample.map(at).join(", ")}`);
  const pq = postQuantumOf(output);
  L.push("", `Post-quantum identifiers (text match, not verified): ${pq.length ? "" : "none."}`);
  for (const [file, items] of groupByFile(pq)) L.push(`- ${file}: ${items.map((x) => x.line).join(", ")}`);
  L.push("");

  L.push("## Dependencies", "");
  const dependencies = dependenciesOf(output);
  if (!dependencies.length) L.push("No crypto library in a dependency manifest.");
  for (const d of dependencies.filter((x) => !x.lockFile)) L.push(`- ${d.file}:${d.line} ${d.ecosystem} ${d.library}`);
  const locks = dependencies.filter((x) => x.lockFile);
  if (locks.length) L.push(`- lock files name ${[...new Set(locks.map((d) => d.library))].sort().join(", ")}`);
  L.push("");

  L.push("## Key and secret files (names only, never opened)", "");
  const keyBlocks = privateKeyBlocksOf(output);
  if (!output.inventory.secretFilesNotOpened.length && !keyBlocks.length) L.push("None.");
  for (const item of output.inventory.secretFilesNotOpened) L.push(`- ${item.file}: ${item.reason}`);
  if (keyBlocks.length) L.push(`- private key blocks inside other files (location only): ${keyBlocks.map(at).join(", ")}`);
  L.push("");

  L.push("## Coverage", "");
  const languages: LanguageRow[] = s.languages.length ? s.languages : (output.coverage.languages ?? []);
  if (languages.length) {
    L.push("| Language | Coverage | Files | Read | Semantic | Line candidates |", "|---|---|---|---|---|---|");
    for (const row of languages) {
      const label = row.coverage === "semantic" ? "semantic (symbols, dataflow, call graph)" : row.coverage === "syntactic" ? "syntactic (parsed; no per-file semantic pass)" : row.coverage === "config" ? "config: text match, not verified" : row.coverage === "not read" ? "not read" : "**not covered**";
      L.push(`| ${row.language} | ${label} | ${row.files} | ${row.read} | ${row.semantic} | ${row.candidates} |`);
    }
    L.push("");
  }
  const files = output.coverage.files;
  L.push(`Files: ${files.listed} listed, ${files.scannedForCandidates} scanned, ${files.accountedFor} accounted for. Semantic facts in: ${Object.entries(files.withSemanticFacts).map(([k, n]) => `${k} ${n}`).join(", ")}.`, "");
  const skipped = Object.entries(files.skipped as Record<string, { count: number }>);
  if (skipped.length) {
    L.push("Not scanned:", "");
    for (const [reason, entry] of skipped) L.push(`- ${entry.count} file(s): ${reason}`);
    L.push("");
  }
  if (output.coverage.notCovered.length) {
    L.push("Languages without a semantic pass (**not covered**):", "", "| Language | Files | Files with candidates | Candidates |", "|---|---|---|---|");
    for (const language of output.coverage.notCovered) L.push(`| ${language.language} | ${language.files} | ${language.filesWithCandidates} | ${language.candidates} |`);
    L.push("");
  }
  L.push(`Models used: ${models.used.join(", ") || "none"}.`, "", "Semantic lookups:", "", "| Lookup | Result |", "|---|---|");
  for (const [lookup, counts] of Object.entries(output.coverage.graph as Record<string, Record<string, number>>)) L.push(`| ${md(lookup)} | ${md(Object.entries(counts).map(([status, n]) => `${n} × ${status}`).join(", ") || "not used")} |`);
  const failures = Object.entries(output.coverage.failures as Record<string, { path: string; error: string }[]>).flatMap(([step, list]) => list.map((failure) => `${step} ${failure.path}: ${String(failure.error).slice(0, 160)}`));
  if (failures.length) L.push("", `Failures: ${failures.join("; ")}.`);
  L.push("", "What this audit does not do:", "");
  for (const item of output.coverage.notRun) L.push(`- ${item}`);
  if (output.coverage.languagesSkipped.length) L.push(`- semantic pass turned off for: ${output.coverage.languagesSkipped.join(", ")}`);
  L.push("- Reach: callers are followed up to 6 calls. Entry points include package exports, framework routes and server actions, and Rust binary and public API roots. Test code and uses whose only known caller roots are tests are reported separately. Command-line findings and findings without usable call-graph information have no computed reach.");
  L.push("- Live systems, infrastructure and vendors: out of scope, code and configuration in this repository only");
  L.push("", "Coverage ledger (Factory format, `factory/coverage-ledger.json`):", "");
  for (const unit of input.ledger) L.push(`- \`${unit.coverage_id}\` ${unit.status}${unit.unresolved.length ? `: ${unit.unresolved.length} unresolved item(s)` : ""}`);
  L.push("");
  return L.join("\n");
}

/* ================================================================================================ */
/* cbom.json: every live finding (the Factory CBOM in factory/ has the confirmed ones only)          */
/* ================================================================================================ */

/** A deterministic 128-bit hex digest (FNV-1a, four lanes), for the CBOM serial number. */
function digest(text: string): string {
  const lanes = [0x811c9dc5, 0x01000193 ^ 0x9e3779b9, 0x2545f491, 0x6c8e9cf5];
  for (let i = 0; i < text.length; i++) for (let l = 0; l < 4; l++) lanes[l] = Math.imul(lanes[l]! ^ (text.charCodeAt(i) + l * 131), 16777619) >>> 0;
  return lanes.map((x) => x.toString(16).padStart(8, "0")).join("");
}
const slug = (text: string) => text.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
const PRIMITIVE: Record<string, string> = { signature: "signature", key_exchange: "key-agree", public_key_encryption: "pke", encryption_at_rest: "pke", other: "other" };
const CBOM_FUNCTION: Record<string, string> = {
  sign: "sign", "jwt-sign": "sign", verify: "verify", "jwt-verify": "verify", keygen: "keygen", "key-agreement": "keyderive", kem: "encapsulate", encrypt: "encrypt", decrypt: "decrypt",
  "key-import": "other", "key-export": "other", "cert-parse": "verify", "cert-create": "sign", "cert-verify": "verify", jwks: "verify", "tls-config": "other", "ssh-auth": "sign", "host-key": "sign",
};

/** A CycloneDX 1.6 cryptography bill of materials: one component per distinct algorithm, with every place it is used, whatever the verdict. */
export function renderCbom(input: { name: string; unit: string; view: ViewFinding[]; asOf: string | null }) {
  const live = countedFindings(input.view).filter((f) => f.verdict !== "rejected");
  const groups = new Map<string, ViewFinding[]>();
  for (const f of live) {
    const key = `${f.asset.family}|${f.asset.algorithm ?? "unknown"}|${f.asset.key_bits ?? ""}|${f.asset.function}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const refs = new Map<string, number>();
  const components = [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, fs]) => {
    const a = fs[0]!.asset;
    const ref = `crypto/${slug(key)}`;
    const index = (refs.get(ref) ?? 0) + 1;
    refs.set(ref, index);
    return {
      type: "cryptographic-asset",
      // Different algorithm names can produce the same slug. The suffix separator cannot occur in a slug.
      "bom-ref": index === 1 ? ref : `${ref}~${index}`,
      name: `${a.algorithm ?? `${a.family} (algorithm not fixed in code)`}${a.key_bits ? ` ${a.key_bits}` : ""}`,
      cryptoProperties: {
        assetType: "algorithm",
        algorithmProperties: {
          primitive: PRIMITIVE[a.function] ?? "other",
          ...(a.parameters ? { curve: a.parameters } : {}),
          ...(a.key_bits ? { parameterSetIdentifier: String(a.key_bits) } : {}),
          cryptoFunctions: [...new Set(fs.map((x) => CBOM_FUNCTION[x.operation ?? ""] ?? "other"))].sort(),
          ...(a.quantum_status === "vulnerable" ? { nistQuantumSecurityLevel: 0 } : {}),
        },
      },
      evidence: { occurrences: fs.map((x) => ({
        location: x.file,
        line: x.line,
        ...(x.offset === undefined ? {} : { offset: x.offset }),
        additionalContext: `${x.api} (${VERDICT_LABEL[x.verdict]}; reach: ${REACH_LABEL[x.reach.status]})`,
      })) },
      properties: [
        { name: "pqc-audit:family", value: a.family },
        { name: "pqc-audit:quantum_status", value: a.quantum_status },
        { name: "pqc-audit:verdicts", value: [...new Set(fs.map((x) => x.verdict))].sort().join(",") },
        { name: "pqc-audit:reach", value: [...new Set(fs.map((x) => x.reach.status))].sort().join(",") },
        { name: "pqc-audit:evidence_level", value: [...new Set(fs.map((x) => x.evidence_level))].sort().join(",") },
      ],
    };
  });
  const h = digest(`${input.unit}|${JSON.stringify(components)}`);
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`,
    version: 1,
    metadata: {
      ...(input.asOf ? { timestamp: `${input.asOf}T00:00:00Z` } : {}),
      tools: { components: [{ type: "application", name: "@codemod/pqc-audit (Codemod 2.1 workflow)", description: "based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT)" }] },
      component: { type: "application", name: input.name, "bom-ref": input.unit },
    },
    components,
  };
}

/* ================================================================================================ */
/* report.html: one self-contained page (no external assets), light and dark                        */
/* ================================================================================================ */

/** Escape text for HTML content and attribute values. */
export function esc(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const HTML_STYLE = `
:root{color-scheme:light dark;--bg:#fff;--fg:#0a0a0a;--muted:#6b6b6b;--line:#e6e6e6;--card:#fafafa;--hover:#f4f4f4;--accent:#0a0a0a;--chip:#f0f0f0;
--nv:#8a5a00;--nv-bg:#fff4d6;--ok:#b42318;--ok-bg:#fee4e2;--rj:#555;--rj-bg:#ededed;--ep:#b42318;--ep-bg:#fee4e2}
@media (prefers-color-scheme:dark){:root{--bg:#0a0a0a;--fg:#f2f2f2;--muted:#9a9a9a;--line:#262626;--card:#121212;--hover:#171717;--accent:#d6ff62;--chip:#1c1c1c;
--nv:#ffd27a;--nv-bg:#3a2a05;--ok:#ffb4ab;--ok-bg:#4a1410;--rj:#bbb;--rj-bg:#262626;--ep:#ffb4ab;--ep-bg:#4a1410}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main{max-width:1180px;margin:0 auto;padding:40px 24px 64px}
code,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}
.brand{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:13px;letter-spacing:.02em}
.dot{width:10px;height:10px;border-radius:50%;background:var(--accent)}
h1{font-size:28px;line-height:1.2;margin:10px 0 4px;letter-spacing:-.02em}
.sub{color:var(--muted);margin:0 0 28px;max-width:760px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:12px}
.card{border:1px solid var(--line);background:var(--card);border-radius:12px;padding:14px 16px}
.card .n{font-size:26px;font-weight:600;letter-spacing:-.02em}
.card .l{color:var(--muted);font-size:12.5px}
.fams{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 32px;color:var(--muted);font-size:13px;align-items:center}
.chip{background:var(--chip);border:1px solid var(--line);border-radius:999px;padding:2px 10px;color:var(--fg)}
.bar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}
input,select{font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px}
input{flex:1;min-width:220px}
input:focus,select:focus{outline:2px solid var(--accent);outline-offset:-1px}
table{width:100%;border-collapse:collapse;border:1px solid var(--line);border-radius:12px;overflow:hidden}
th{text-align:left;font-weight:500;color:var(--muted);font-size:12.5px;background:var(--card);border-bottom:1px solid var(--line);padding:10px 12px}
td{padding:10px 12px;border-top:1px solid var(--line);vertical-align:top}
tr.row{cursor:pointer}
tr.row:hover td{background:var(--hover)}
tr.row td:first-child{white-space:nowrap}
.tw{display:inline-block;width:14px;color:var(--muted);transition:transform .1s}
tr.row[aria-expanded=true] .tw{transform:rotate(90deg)}
tr.more td{border-top:0;background:var(--card);padding:6px 12px 16px 38px}
tr.more h3{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:10px 0 4px;font-weight:500}
ol,ul{margin:0;padding-left:20px}
li{margin:2px 0}
.v{display:inline-block;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:500;white-space:nowrap}
.v-needs_validation{color:var(--nv);background:var(--nv-bg)}
.v-confirmed{color:var(--ok);background:var(--ok-bg)}
.v-rejected{color:var(--rj);background:var(--rj-bg)}
.r{display:inline-block;border-radius:999px;padding:1px 9px;font-size:12px;white-space:nowrap;border:1px solid var(--line);color:var(--muted)}
.r-entry-point{color:var(--ep);background:var(--ep-bg);border-color:transparent;font-weight:500}
.chain{list-style:none;padding-left:0}
.chain li{padding-left:14px;position:relative}
.chain li:before{content:"↓";position:absolute;left:0;color:var(--muted)}
.chain li:first-child:before{content:"→"}
.muted{color:var(--muted)}
.empty{border:1px dashed var(--line);border-radius:12px;padding:24px;color:var(--muted);text-align:center}
footer{margin-top:28px;color:var(--muted);font-size:12.5px}
footer a{color:inherit}
`;

const HTML_SCRIPT = `
(function(){
  var q=document.getElementById("q"),v=document.getElementById("v"),r=document.getElementById("r"),n=document.getElementById("shown");
  var rows=[].slice.call(document.querySelectorAll("tr.row"));
  function apply(){
    var t=q.value.trim().toLowerCase(),w=v.value,x=r.value,c=0;
    rows.forEach(function(row){
      var ok=(!w||row.getAttribute("data-verdict")===w)&&(!x||row.getAttribute("data-reach")===x)&&(!t||row.getAttribute("data-text").indexOf(t)!==-1);
      row.hidden=!ok;var m=row.nextElementSibling;m.hidden=!ok||row.getAttribute("aria-expanded")!=="true";if(ok)c++;
    });
    n.textContent=c+" of "+rows.length;
  }
  function toggle(row){var o=row.getAttribute("aria-expanded")==="true";row.setAttribute("aria-expanded",o?"false":"true");row.nextElementSibling.hidden=o;}
  rows.forEach(function(row){
    row.addEventListener("click",function(){toggle(row);});
    row.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle(row);}});
  });
  q.addEventListener("input",apply);v.addEventListener("change",apply);r.addEventListener("change",apply);apply();
})();
`;

/** The HTML report: counts, then the findings, filterable by text, verdict and reach, each with its reach, resolution and blockers. */
export function renderHtml(input: { name: string; view: ViewFinding[]; summary: Summary }): string {
  const s = input.summary;
  const findings = countedFindings(input.view);
  const card = (n: unknown, label: string) => `<div class="card"><div class="n">${esc(n)}</div><div class="l">${esc(label)}</div></div>`;
  const families = Object.entries(s.byFamily);
  const rows = findings.map((f) => {
    const a = f.asset;
    const where = `${f.file}:${f.line}${f.column === undefined ? "" : `:${f.column}`}`;
    const text = [where, f.api, f.callee, f.wrapper?.via, a.family, a.algorithm, a.parameters, a.key_bits, VERDICT_LABEL[f.verdict], REACH_LABEL[f.reach.status], ...f.reach.entries.flatMap((entry) => [...entry.reason, ...entry.chain.map((link) => link.name)])].filter((x) => x !== null && x !== undefined).join(" ").toLowerCase();
    const chains = f.reach.entries.map((entry) => `<ul class="chain"><li><strong>${esc(entry.reason.join(", "))}</strong></li>${entry.chain.map((link, i) => `<li><code>${esc(link.name)}</code> <span class="muted">·</span> <code>${esc(at(link))}</code>${link.callSite && i < entry.chain.length - 1 ? ` <span class="muted">calls at</span> <code>${esc(at(link.callSite))}</code>` : ""}</li>`).join("")}<li><code>${esc(f.api)}</code> <span class="muted">·</span> <code>${esc(where)}</code></li></ul>`).join("");
    const more = [
      `<h3>Reach</h3>`,
      `<p>${esc(f.reach.summary)}</p>`,
      chains,
      `<h3>How it was resolved</h3>`,
      f.wrapper?.role === "call-site" ? `<p>${esc(f.wrapper.via)}. Chain: ${esc(f.wrapper.chain.map((link) => `${link.name} (${at(link)})`).join(" → "))} → <code>${esc(f.wrapper.inner.api)}</code> at <code>${esc(at(f.wrapper.inner))}</code>.</p>` : "",
      f.how.length ? `<ol>${f.how.map((h) => `<li><code>${esc(at(h))}</code> <span class="muted">·</span> ${esc(h.what)}</li>`).join("")}</ol>` : `<p class="muted">No hops recorded.</p>`,
      f.verdict === "rejected" ? `<h3>Why rejected</h3><p>${esc(f.reason)}</p>` : `<h3>Blockers</h3>${f.blockers.length ? `<ul>${f.blockers.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : `<p class="muted">None: the code fixes what this finding needs.</p>`}`,
      f.validation_plan.length ? `<h3>Next</h3><ol>${f.validation_plan.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>` : "",
    ].join("");
    return [
      `<tr class="row" tabindex="0" aria-expanded="false" data-verdict="${esc(f.verdict)}" data-reach="${esc(f.reach.status)}" data-text="${esc(text)}">`,
      `<td><span class="tw">›</span><code>${esc(where)}</code></td>`,
      `<td><code>${esc(f.api)}</code></td>`,
      `<td>${esc(a.algorithm ?? "—")}${a.family && a.family !== "unknown" ? ` <span class="muted">(${esc(a.family)})</span>` : ""}</td>`,
      `<td>${a.key_bits === null ? `<span class="muted">not fixed</span>` : esc(a.key_bits)}</td>`,
      `<td><span class="r r-${esc(f.reach.status)}">${esc(REACH_LABEL[f.reach.status])}</span></td>`,
      `<td><span class="v v-${esc(f.verdict)}">${esc(VERDICT_LABEL[f.verdict])}</span></td>`,
      `</tr>`,
      `<tr class="more" hidden><td colspan="6">${more}</td></tr>`,
    ].join("");
  });
  const L: string[] = [];
  L.push(`<!doctype html>`, `<html lang="en">`, `<head>`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`);
  L.push(`<title>PQC audit: ${esc(input.name)}</title>`, `<style>${HTML_STYLE}</style>`, `</head>`, `<body>`, `<main>`);
  L.push(`<div class="brand"><span class="dot"></span><span>@codemod/pqc-audit</span></div>`);
  L.push(`<h1>Public-key crypto audit: ${esc(input.name)}</h1>`);
  L.push(`<p class="sub">Where this repository uses RSA, ECDSA, EdDSA, ECDH, DH or DSA, the algorithms a large quantum computer breaks, how much of each use the code itself decides, and whether an entry point (a package export, a route handler, a server action) reaches it. Code only: nothing was observed on a running system and no key material was read. This is not a certification.</p>`);
  L.push(`<div class="cards">`, card(s.findings.needs_validation, "needs validation"), card(s.findings.confirmed, "confirmed"), card(s.reach.entryPoint, "reachable from an entry point"), card(s.reach.testOnly, "test only"), card(s.codeDetermined, "code fixes algorithm and key size"), card(s.findings.rejected, "rejected (not crypto)"), card(s.unclassifiedCandidates, "candidate lines, not verified"), `</div>`);
  L.push(`<div class="fams"><span>By family</span>${families.length ? families.map(([k, n]) => `<span class="chip">${esc(k)} ${esc(n)}</span>`).join("") : `<span>none</span>`}</div>`);
  if (!findings.length) {
    L.push(`<div class="empty">No public-key use was found by the semantic checks. Read the candidate lines and coverage in <a href="REPORT.md">REPORT.md</a> before concluding anything.</div>`);
  } else {
    const reachOptions = (Object.keys(REACH_LABEL) as ReachView["status"][]).map((status) => `<option value="${status}">${REACH_LABEL[status]}</option>`).join("");
    L.push(`<div class="bar"><input id="q" type="search" placeholder="Filter by file, library, algorithm, route…" aria-label="Filter findings"><select id="v" aria-label="Verdict"><option value="">All verdicts</option>${(["needs_validation", "confirmed", "rejected"] as const).map((v) => `<option value="${v}">${VERDICT_LABEL[v]}</option>`).join("")}</select><select id="r" aria-label="Reach"><option value="">Any reach</option>${reachOptions}</select><span class="muted" id="shown" style="align-self:center"></span></div>`);
    L.push(`<table>`, `<thead><tr><th>Where</th><th>Library / API</th><th>Algorithm</th><th>Key size</th><th>Reach</th><th>Verdict</th></tr></thead>`, `<tbody>`, ...rows, `</tbody>`, `</table>`);
  }
  L.push(`<footer>Click a row for how it is reached, how the call was resolved and what blocks a confirmed verdict. Candidate lines, lookalikes, dependencies and coverage are in <a href="REPORT.md">REPORT.md</a>; everything is in <a href="findings.json">findings.json</a> and <a href="cbom.json">cbom.json</a>; the Factory-format findings and coverage ledger are in <code>factory/</code>. Made by <code>@codemod/pqc-audit</code>, based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT).</footer>`);
  L.push(`</main>`, findings.length ? `<script>${HTML_SCRIPT}</script>` : "", `</body>`, `</html>`, "");
  return L.join("\n");
}

/* ================================================================================================ */
/* The terminal summary                                                                             */
/* ================================================================================================ */

/** The readable summary the run prints, one string per line. The first line is the one-line summary. */
export function renderSummaryText(input: { name: string; view: ViewFinding[]; summary: Summary }): string[] {
  const s = input.summary;
  const live = countedFindings(input.view).filter((f) => f.verdict !== "rejected");
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const byCount = (a: [string, number], b: [string, number]) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1);
  const tally = (items: ViewFinding[], key: (f: ViewFinding) => string): [string, number][] => {
    const map = new Map<string, number>();
    for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
    return [...map.entries()].sort(byCount);
  };
  const list = (pairs: [string, number][]) => pairs.map(([k, n]) => `${k} ${n}`).join(", ");
  const algorithm = (f: ViewFinding) => String(f.asset.algorithm ?? (f.asset.family !== "unknown" ? f.asset.family : "unknown"));
  const nv = s.findings.needs_validation;
  const unrated = live.filter((f) => f.verdict === "needs_validation" && f.codeDetermined && !f.kms).length;

  const L: string[] = [];
  L.push(`PQC audit of ${input.name}: ${live.length ? `${plural(live.length, "public-key use")} found in code${s.reach.entryPoint ? `, ${s.reach.entryPoint} reachable from an entry point` : ""}` : "no public-key use found in code"}`);
  L.push(`  Verdicts:   ${s.findings.confirmed} confirmed, ${nv} need validation, ${s.findings.rejected} rejected (named like crypto, not crypto)`);
  if (live.length) {
    const levels = tally(live.filter((f) => f.verdict === "confirmed"), (f) => f.severity ?? "unrated");
    L.push(`  Severity:   ${levels.length ? list(levels) : `none rated yet (severity comes from ${REVIEW_FILE}, see the README)`}`);
    L.push(`  Reach:      ${[[s.reach.entryPoint, "from an entry point"], [s.reach.testOnly, "test only"], [s.reach.called, "called internally only"], [s.reach.noCallers, "no callers found"], [s.reach.topLevel, "at module load"], [s.reach.notComputed, "not computed"]].filter(([n]) => n).map(([n, label]) => `${n} ${label}`).join(", ")}`);
    L.push(`  Families:   ${list((Object.entries(s.byFamily) as [string, number][]).sort(byCount))}`);
    L.push(`  Algorithms: ${list(tally(live, algorithm))}`);
    const files = tally(live, (f) => f.file);
    const width = Math.min(60, Math.max(...files.slice(0, 5).map(([f]) => f.length)));
    L.push(`  Top files:`);
    for (const [file, n] of files.slice(0, 5)) {
      const algs = tally(live.filter((f) => f.file === file), algorithm).map(([k]) => k).join(", ");
      L.push(`    ${file.padEnd(width)}  ${String(n).padStart(3)}  ${algs}`);
    }
    if (files.length > 5) L.push(`    … and ${plural(files.length - 5, "more file")}`);
  }
  const also = [
    s.unclassifiedCandidates ? `${plural(s.unclassifiedCandidates, "candidate line")} (config, prose, other languages)` : "",
    s.lookalikes ? plural(s.lookalikes, "lookalike") : "",
    s.notModeledImports ? `${plural(s.notModeledImports, "library", "libraries")} no model covers` : "",
    s.dependencies ? plural(s.dependencies, "crypto dependency", "crypto dependencies") : "",
    s.postQuantum ? plural(s.postQuantum, "post-quantum identifier") : "",
    s.keyAndSecretFiles ? `${plural(s.keyAndSecretFiles, "key or secret file")} (by name, never opened)` : "",
    s.privateKeyBlocks ? `${plural(s.privateKeyBlocks, "private key block")} inside other files (location only)` : "",
  ].filter(Boolean);
  if (also.length) L.push(`  Listed, not verified: ${also.join(", ")}`);
  if (s.languages.length) L.push(`  Languages: ${s.languages.map((row) => `${row.language} ${row.coverage} ${row.files}`).join(", ")}`);
  else if (s.notCovered.length) L.push(`  Not covered: ${s.notCovered.join(", ")} (candidate lines only)`);
  if (s.wrapperSites) L.push(`  Wrappers:   ${s.wrapperSites} call site${s.wrapperSites === 1 ? "" : "s"} of a function of this repository (the library call inside is not counted again)`);
  if (s.review.error) L.push(`  Review file: ${s.review.error}`);
  else if (s.review.ignored) L.push(`  Review file: ${plural(s.review.ignored, "entry", "entries")} without a severity ignored (only a rated entry confirms a finding)`);

  const next: string[] = [live.length ? `Open ${REPORT_DIR}/report.html: click a finding for how it is reached, how it was resolved and what blocks a confirmed verdict.` : `Open ${REPORT_DIR}/report.html for the full inventory.`];
  if (s.reach.entryPoint) next.push(`Start with the ${plural(s.reach.entryPoint, "finding")} an entry point reaches (filter Reach: entry point).`);
  const open = nv - unrated;
  if (open > 0) next.push(`${plural(open, "finding")} ${open === 1 ? "depends" : "depend"} on a key, certificate or config: check key type and size from public metadata (never the private key).`);
  if (unrated > 0) next.push(`${plural(unrated, "finding")} ${unrated === 1 ? "is" : "are"} fully fixed in code: rate severity, exposure and blast radius in ${REVIEW_FILE} and run again to confirm ${unrated === 1 ? "it" : "them"}.`);
  const unverified = [s.unclassifiedCandidates ? "candidate lines" : "", s.lookalikes ? "lookalikes" : ""].filter(Boolean).join(" and ");
  if (unverified) next.push(`Read the ${unverified} in ${REPORT_DIR}/REPORT.md: this scan does not verify them.`);
  if (!live.length) next.push(`No finding is not proof of no crypto: read the coverage section of ${REPORT_DIR}/REPORT.md.`);
  else next.push(`Plan replacements: ML-KEM (FIPS 203) for key exchange and encryption, ML-DSA (FIPS 204) for signatures.`);
  L.push(`  Next:`);
  next.forEach((t, i) => L.push(`    ${i + 1}. ${t}`));
  return L;
}

/* ================================================================================================ */
/* Everything at once                                                                               */
/* ================================================================================================ */

/**
 * The files of `pqc-report/` (path → text), the counts the run returns and the lines it prints.
 * `done` is `crypto-inventory-1`'s `finalize` of `output` with the same review. Deterministic: no
 * clock is read; `asOf` is the only date and is left out when not given.
 */
export function buildReport(input: { output: any; done: { findings: any[]; sites: FindingSites; ledger: any[]; cbom: any }; review: ReviewLoad; overlay: ReviewOverlay; asOf: string | null }) {
  const { output, done, asOf } = input;
  const view = applyWrappers(viewFindings(output, done.findings, done.sites, input.overlay), output.wrappers ?? [], { overlay: input.overlay, unit: output.scope.unit });
  const summary = summaryOf(output, view, { source: input.review.source, entries: input.overlay.entries.length, ignored: reviewIgnored(input.review, output.scope.unit), error: input.review.error });
  const name = output.scope.name;
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const factoryCbom = JSON.parse(JSON.stringify(done.cbom));
  if (!asOf && factoryCbom?.metadata) delete factoryCbom.metadata.timestamp;
  const findingsJson = {
    schema: "pqc-audit-report/2",
    tool: { name: "@codemod/pqc-audit", engine: "codemod 2.1", upstream: UPSTREAM },
    scope: output.scope,
    ...(asOf ? { asOf } : {}),
    summary,
    findings: view,
    dependencies: dependenciesOf(output),
    privateKeyBlocks: privateKeyBlocksOf(output),
    postQuantum: postQuantumOf(output),
    audit: output,
  };
  const files: Record<string, string> = {
    [`${REPORT_DIR}/report.html`]: renderHtml({ name, view, summary }),
    [`${REPORT_DIR}/REPORT.md`]: renderMarkdown({ output, view, summary, ledger: done.ledger, asOf }),
    [`${REPORT_DIR}/findings.json`]: json(findingsJson),
    [`${REPORT_DIR}/cbom.json`]: json(renderCbom({ name, unit: output.scope.unit, view, asOf })),
    [`${REPORT_DIR}/factory/findings.json`]: json(done.findings),
    [`${REPORT_DIR}/factory/coverage-ledger.json`]: json(done.ledger),
    [`${REPORT_DIR}/factory/cbom.json`]: json(factoryCbom),
  };
  const counts = {
    confirmed: summary.findings.confirmed,
    needsValidation: summary.findings.needs_validation,
    rejected: summary.findings.rejected,
    reachableFromEntryPoint: summary.reach.entryPoint,
    testOnly: summary.reach.testOnly,
    byFamily: summary.byFamily,
    candidateLines: summary.unclassifiedCandidates,
    /** 1.0.x name for `candidateLines`, kept for scripts that read the 1.0.x counts. */
    textMatches: summary.unclassifiedCandidates,
    report: `${REPORT_DIR}/report.html`,
  };
  return { files, view, summary, counts, lines: renderSummaryText({ name, view, summary }) };
}
