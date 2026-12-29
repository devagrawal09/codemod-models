import type { SgNode } from "codemod/ast-grep";
import { type ApiContext, type ApiHit, type ApiIndex, type ApiRef, apiCalls, apiMatches, apiOfCall, apiOfExpression, indexLibraries, libraryOf, selectArgs, sinkHitsOf, unmodeledImports, valueApi } from "./api.ts";
import { type JsLanguage, type Lookups, argNode, args, fieldValues, isTagged, calleeChain, chainCalls, constValue, enclosingFn, ident, loc, lookupsFor, named, numVal, optionValue, resolveCall, resolveIdent, strVal, traceValue, unwrap } from "./resolve.ts";
import type { AuditOutput, Evidence, Finding, FrameworkSecurity, Ledger, LibrarySecurity, Loc, SinkHit } from "./types.ts";

export * from "./types.ts";
export type { ApiContext, ApiHit, ApiIndex, ApiRef } from "./api.ts";
export type { CalleeResolution, Hop, JsLanguage, Lookups, Resolution, ValueTrace } from "./resolve.ts";

/** The versions one package.json declares, with the directory it governs. JSON, so a step can return it. */
export interface Manifest {
  /** The manifest's directory, `""` for the root. */
  dir: string;
  deps: Record<string, string>;
}

const majorKey = (version: string): [number, number] => {
  const [major, minor] = version.split(".").map((part) => Number.parseInt(part, 10));
  return [major ?? 0, major === 0 ? minor ?? 0 : 0];
};

/** A package.json's declared versions (dependencies, dev, peer and optional), or null when it does not parse. */
function manifestOf(path: string, text: string): Manifest | null {
  try {
    const json = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
    const deps: Record<string, string> = {};
    for (const key of ["optionalDependencies", "peerDependencies", "devDependencies", "dependencies"]) {
      for (const [name, range] of Object.entries(json[key] ?? {})) if (typeof range === "string") deps[name] = range;
    }
    return { dir: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "", deps };
  } catch {
    return null;
  }
}

/** The versions declared for a file: every manifest above it, the nearest winning. */
function declaredFor(manifests: readonly Manifest[], path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const manifest of [...manifests].sort((a, b) => a.dir.length - b.dir.length)) {
    if (manifest.dir === "" || path.startsWith(`${manifest.dir}/`)) Object.assign(out, manifest.deps);
  }
  return out;
}

/**
 * The modeled major for a declared range: the lowest modeled major at or above the range's first
 * version (a major between two models is read by the newer one, whose API it is usually closer
 * to), and the highest when the range is newer than every model. When nothing is declared
 * or the range names no version (`*`, `latest`, `workspace:*`) it is `fallback` (a caller's most-used
 * major), else the highest. Majors are written as the packages are: `"7"`, `"0.3"`.
 */
function modeledMajor(range: string | undefined, modeled: readonly string[], fallback?: string): string {
  const sorted = [...modeled].sort((a, b) => majorKey(a)[0] - majorKey(b)[0] || majorKey(a)[1] - majorKey(b)[1]);
  const found = /(\d+)(?:\.(\d+))?/.exec((range ?? "").replace(/^npm:[^@]*@?[^@]*@/, ""));
  if (!found) return fallback !== undefined && sorted.includes(fallback) ? fallback : sorted.at(-1)!;
  const wanted: [number, number] = [Number(found[1]), Number(found[1]) === 0 ? Number(found[2] ?? 0) : 0];
  for (const major of sorted) {
    const key = majorKey(major);
    if (key[0] > wanted[0] || (key[0] === wanted[0] && key[1] >= wanted[1])) return major;
  }
  return sorted.at(-1)!;
}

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
  models: readonly string[];
  notModeled: readonly { module: string; line: number }[];
  notInApiTable: readonly { api: string; line: number }[];
  lookups: Record<string, Record<string, number>>;
  limits: readonly string[];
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
    /** A package.json's declared versions. */
    manifest: manifestOf,
    /** The versions declared for a file by the manifests above it. */
    declaredFor,
    /** The modeled major a declared range falls in. */
    modeledMajor,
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
