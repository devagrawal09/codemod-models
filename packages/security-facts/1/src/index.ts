import type { SgNode } from "codemod/ast-grep";
import { type ApiContext, type ApiHit, type ApiIndex, type ApiRef, apiCalls, apiMatches, apiOfCall, apiOfExpression, indexLibraries, libraryOf, selectArgs, sinkHitsOf, unmodeledImports, valueApi } from "./api.ts";
import { type JsLanguage, type Lookups, argNode, args, fieldValues, isTagged, calleeChain, chainCalls, constValue, enclosingFn, ident, loc, lookupsFor, named, numVal, optionValue, resolveCall, resolveIdent, strVal, traceValue, unwrap } from "./resolve.ts";
import type { AuditOutput, Evidence, Finding, FrameworkSecurity, Ledger, LibrarySecurity, Loc, SinkHit } from "./types.ts";

export * from "./types.ts";
export type { ApiContext, ApiHit, ApiIndex, ApiRef } from "./api.ts";
export type { CalleeResolution, Hop, JsLanguage, Lookups, Resolution, ValueTrace } from "./resolve.ts";

/** A count of sampled places. */
interface Tally {
  count: number;
  sample: Loc[];
}

const bump = (map: Map<string, Tally>, key: string, at: Loc, max = 5) => {
  const tally = map.get(key) ?? { count: 0, sample: [] };
  tally.count += 1;
  if (tally.sample.length < max) tally.sample.push(at);
  map.set(key, tally);
};

/** What one file contributes to an audit's ledger. JSON, so a `forEachFile` callback can return it. */
export interface FileCoverage {
  file: string;
  models: string[];
  notModeled: { module: string; line: number }[];
  notInApiTable: { api: string; line: number }[];
  lookups: Record<string, Record<string, number>>;
  limits: string[];
}

/** The ledger of an audit from its files' coverage and the listing of the target. */
export function ledger(parts: { listed: readonly string[]; scanned: readonly FileCoverage[]; skipped: Record<string, string[]>; covered: string[]; notCovered: Record<string, number>; limits?: string[] }): Ledger {
  const notModeled = new Map<string, Tally>();
  const notInApiTable = new Map<string, Tally>();
  const lookups: Record<string, Record<string, number>> = {};
  const used = new Set<string>();
  const limits = new Set<string>(parts.limits ?? []);
  for (const file of parts.scanned) {
    for (const name of file.models) used.add(name);
    for (const entry of file.notModeled) bump(notModeled, entry.module, { file: file.file, line: entry.line });
    for (const entry of file.notInApiTable) bump(notInApiTable, entry.api, { file: file.file, line: entry.line });
    for (const [lookup, counts] of Object.entries(file.lookups)) for (const [status, n] of Object.entries(counts)) ((lookups[lookup] ??= {})[status] = (lookups[lookup]![status] ?? 0) + n);
    for (const limit of file.limits) limits.add(limit);
  }
  const sorted = (map: Map<string, Tally>) => [...map].sort(([a], [b]) => a.localeCompare(b));
  return {
    files: {
      listed: parts.listed.length,
      scanned: parts.scanned.length,
      skipped: Object.fromEntries(Object.entries(parts.skipped).sort(([a], [b]) => a.localeCompare(b)).map(([reason, files]) => [reason, { count: files.length, sample: files.slice(0, 10) }])),
    },
    languages: { covered: parts.covered, notCovered: Object.entries(parts.notCovered).sort(([a], [b]) => a.localeCompare(b)).map(([language, files]) => ({ language, files })) },
    models: {
      used: [...used].sort(),
      notModeled: sorted(notModeled).map(([module, tally]) => ({ module, files: new Set(tally.sample.map((s) => s.file)).size, sample: tally.sample })),
      notInApiTable: sorted(notInApiTable).map(([api, tally]) => ({ api, count: tally.count, sample: tally.sample })),
    },
    lookups,
    limits: [...limits].sort(),
  };
}

const SARIF_LEVEL: Record<string, string> = { tainted: "error", unguarded: "error", confirmable: "warning", needs_validation: "note", needs_review: "warning", unknown: "note" };

/** An audit's findings as SARIF 2.1.0. */
export function sarif(output: AuditOutput, tool: { name: string; version: string }) {
  const rules = [...new Set(output.findings.map((finding) => finding.rule))].sort();
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: tool.name, version: tool.version, rules: rules.map((id) => ({ id })) } },
        results: output.findings.map((finding) => ({
          ruleId: finding.rule,
          level: SARIF_LEVEL[finding.verdict] ?? "note",
          message: { text: finding.message },
          locations: [{ physicalLocation: { artifactLocation: { uri: finding.file }, region: { startLine: finding.line } } }],
          relatedLocations: finding.evidence.map((evidence, id) => ({ id, message: { text: `${evidence.role}: ${evidence.note} (${evidence.by})` }, physicalLocation: { artifactLocation: { uri: evidence.file }, region: { startLine: evidence.line } } })),
          properties: { verdict: finding.verdict, library: finding.library },
        })),
      },
    ],
  };
}

/** A stable id for a finding: its rule and place. */
export const findingId = (rule: string, at: Loc, extra = ""): string => `${rule}:${at.file}:${at.line}${extra ? `:${extra}` : ""}`;

/** Sort by file, line, then rule. */
export const byPlace = <T extends Loc & { rule?: string }>(a: T, b: T): number => a.file.localeCompare(b.file) || a.line - b.line || (a.rule ?? "").localeCompare(b.rule ?? "");

/**
 * The security vocabulary's generic pieces. Call it inside a step:
 *
 * ```ts
 * const facts = securityFacts();
 * const ctx = facts.context([pg().security(), node().security()], "typescript");
 * const hits = await facts.apiCalls(root, ctx);
 * ```
 *
 * It names no library and no framework: everything it finds comes from the facts it is given.
 */
export function securityFacts() {
  return {
    /** Index libraries and make the lookups for one file's language. */
    context: (libraries: readonly LibrarySecurity[], language: JsLanguage): ApiContext => ({ index: indexLibraries(libraries), lookups: lookupsFor(language) }),
    /** Every call and `new` under a node that reaches a modeled library's API. */
    apiCalls,
    /** The API one call reaches, or null. */
    apiOfCall: (call: SgNode, ctx: ApiContext) => apiOfCall(call, ctx),
    /** Whether a fact's API pattern names an API. */
    apiMatches,
    /** The API an expression is: a call's, or an export named without being called. */
    apiOfExpression,
    /** The library value an expression holds, followed to the call that made it. */
    valueApi,
    /** The library a module specifier belongs to. */
    libraryOf,
    /** Sink calls among API hits, joined with the sinks the frameworks find themselves. */
    sinkHits: (hits: readonly ApiHit[], ctx: ApiContext, root: SgNode, frameworks: readonly FrameworkSecurity[] = []): SinkHit[] => [...sinkHitsOf(hits, ctx), ...frameworks.flatMap((framework) => framework.sinks(root))],
    /** The nodes a fact's `args` select on a call. */
    selectArgs,
    /** One selected argument node. */
    argNode,
    /** Where a value comes from: a literal, a `const`, dataflow, or unknown. */
    traceValue,
    /** Imports of packages no given model covers. */
    unmodeled: unmodeledImports,
    /** The coverage ledger of an audit. */
    ledger,
    /** SARIF 2.1.0 from an audit's output. */
    sarif,
    findingId,
    byPlace,
    /** Syntax helpers the concept models share. */
    syntax: { loc, ident, strVal, numVal, named, args, fieldValues, isTagged, unwrap, calleeChain, chainCalls, constValue, optionValue, enclosingFn, resolveCall, resolveIdent },
  };
}

export type { Evidence, Finding, Lookups as SecurityLookups };
export default securityFacts;
