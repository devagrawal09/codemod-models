import type { FileScan, HeaderFact, Lookalike, Marker, Use } from "./js.ts";
import type { RustFileScan, RustHeader, RustUse } from "./rust.ts";

/** A candidate location from a line scanner: a place to read, never a finding. */
export interface CandidateLike {
  pattern: string;
  family: string;
  file: string;
  line: number;
  library?: string;
  ecosystem?: string;
}

/** A command-line record from a scripts and CI reader. */
export interface CommandLike {
  file: string;
  line: number;
  tool: string;
  api: string;
  operation: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  proposed: "confirmable" | "needs_validation";
  blockers: string[];
}

/** What one file gave the text pass: its candidates, how many were capped, its command records. */
export interface TextFile {
  file: string;
  candidates: CandidateLike[];
  suppressed: number;
  commands: CommandLike[];
}

/** A JavaScript or TypeScript file's scan, with the imports no model covers. */
export type JsFile = Partial<FileScan> & { file: string; language?: string; notModeled?: { module: string; line: number }[] };

/** A file the engine could not read or a callback that threw. */
export interface Failure {
  path: string;
  error: string;
}

/** A `forEachFile` step's result. */
export interface Pass<T> {
  outputs: readonly T[];
  failures: readonly Failure[];
}

/** A step result is deeply frozen. Readers take this; they do not write the input. */
export type ReadonlyDeep<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer U)[]
    ? readonly ReadonlyDeep<U>[]
    : T extends object
      ? { readonly [K in keyof T]: ReadonlyDeep<T[K]> }
      : T;

/** Everything the workflow gathered, for `assemble`. */
export interface Parts {
  scanner: string;
  scope: { kind: string; name: string; unit: string };
  params: { include: string[]; ts: string[]; tsx: string[]; js: string[]; rust: string[]; walk: string[]; py?: string[] };
  /** Every listed file, and the secret and key files among them (names only). */
  listing: { all: string[]; found: { file: string; reason: string }[] };
  text: Pass<TextFile>;
  typescript: Pass<JsFile>;
  tsx: Pass<JsFile>;
  javascript: Pass<JsFile>;
  rust: Pass<RustFileScan>;
  /** Whether a path is in an ignored directory (dependencies, build output, VCS). */
  ignoredDir: RegExp;
  /** Whether a path is named like a secret or key file. */
  secretOrKey: (path: string) => boolean;
  /** Extensions the text pass reads that no semantic pass classifies, with the language. */
  notCovered: Record<string, string>;
  /** Source extensions the text pass does not read at all, with the language. */
  notRead: Record<string, string>;
  /** What was not run, with the reason. */
  notRun: string[];
}

/** One language the text pass read and no semantic pass classified. */
export interface NotCovered {
  language: string;
  files: number;
  filesWithCandidates: number;
  candidates: number;
  semantics: string;
}

/** The `pqc-audit/2` output: the inventory, the observations and the coverage. JSON. */
export interface AuditOutput {
  schema: "pqc-audit/2";
  scanner: string;
  scope: { kind: string; name: string; unit: string };
  params: Parts["params"];
  inventory: { note: string; byPattern: Record<string, number>; candidates: CandidateLike[]; secretFilesNotOpened: { file: string; reason: string }[] };
  observations: {
    uses: Use[];
    rustUses: RustUse[];
    commands: CommandLike[];
    rustImports: (RustFileScan["imports"][number] & {})[];
    lookalikes: (Lookalike & { lang: string })[];
    markers: (Marker & { lang: string })[];
  };
  headers: ((HeaderFact | RustHeader) & { lang: string })[];
  coverage: {
    files: { listed: number; scannedForCandidates: number; skipped: Record<string, { count: number; byExtension: Record<string, number>; sample: string[] }>; accountedFor: number; withSemanticFacts: Record<string, number> };
    notCovered: NotCovered[];
    candidateFiles: number;
    filesScanned: number;
    suppressed: number;
    failures: Record<string, Failure[]>;
    graph: Record<string, Record<string, number>>;
    rustProbes: string[];
    languagesSkipped: string[];
    notRun: string[];
    models: { used: string[]; notModeled: { module: string; files: number; sample: { file: string; line: number }[] }[]; notInApiTable: { api: string; count: number; sample: { file: string; line: number }[] }[] };
  };
}

const extensionOf = (file: string) => (/\.([A-Za-z0-9]+)$/.exec(file.split("/").pop()!)?.[1] ?? "").toLowerCase();
const byFileLine = (a: { file: string; line: number }, b: { file: string; line: number }) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1);
const count = <T>(items: readonly T[], key: (item: T) => string) => items.reduce<Record<string, number>>((map, item) => ((map[key(item)] = (map[key(item)] ?? 0) + 1), map), {});

/** Counts of places by a key, with up to five sample places each, sorted by key. */
function tally(entries: { key: string; file: string; line: number }[]) {
  const map = new Map<string, { count: number; files: Set<string>; sample: { file: string; line: number }[] }>();
  for (const entry of entries) {
    const item = map.get(entry.key) ?? { count: 0, files: new Set<string>(), sample: [] };
    item.count += 1;
    item.files.add(entry.file);
    if (item.sample.length < 5) item.sample.push({ file: entry.file, line: entry.line });
    map.set(entry.key, item);
  }
  return [...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The `pqc-audit/2` output from what the passes gave: observations sorted by place, every listed
 * file accounted for (scanned, or skipped with a reason), languages without a semantic pass
 * reported as not covered with their candidate counts, the lookups' results counted, and the
 * models used, the imports no model covers and the calls into a model that no fact covers.
 * Deterministic: inputs are in path order, everything is sorted.
 */
export function assemble(parts: Parts): AuditOutput {
  const { text, rust } = parts;
  const candidates = text.outputs.flatMap((output) => output.candidates);
  const byPattern: Record<string, number> = {};
  for (const candidate of candidates) byPattern[candidate.pattern] = (byPattern[candidate.pattern] ?? 0) + 1;
  const jsLike = [...parts.typescript.outputs, ...parts.tsx.outputs, ...parts.javascript.outputs];
  const uses = jsLike.flatMap((output) => output.uses ?? []).sort(byFileLine);
  const headers = [...jsLike.flatMap((output) => (output.headers ?? []).map((header) => ({ lang: "typescript", ...header }))), ...rust.outputs.flatMap((output) => output.headers.map((header) => ({ lang: "rust", ...header })))];
  const rustUses = rust.outputs.flatMap((output) => output.uses).sort(byFileLine);
  const rustImports = rust.outputs.flatMap((output) => output.imports);
  const lookalikes = [...jsLike.flatMap((output) => (output.lookalikes ?? []).map((item) => ({ lang: "typescript", ...item }))), ...rust.outputs.flatMap((output) => output.lookalikes.map((item) => ({ lang: "rust", ...item })))].sort(byFileLine);
  const markers = [...jsLike.flatMap((output) => (output.markers ?? []).map((item) => ({ lang: "typescript", ...item }))), ...rust.outputs.flatMap((output) => output.markers.map((item) => ({ lang: "rust", ...item })))].sort(byFileLine);
  const commands = text.outputs.flatMap((output) => output.commands).sort(byFileLine);
  const rustProbes = [...new Set(rust.outputs.map((output) => JSON.stringify(output.probes)))].slice(0, 20);

  const scanned = new Set(text.outputs.map((output) => output.file));
  const failedFiles = new Set(text.failures.map((failure) => failure.path));
  const secretNames = new Set(parts.listing.found.map((item) => item.file));
  const skipped: Record<string, { count: number; byExtension: Record<string, number>; sample: string[] }> = {};
  const skip = (reason: string, file: string) => {
    const entry = (skipped[reason] ??= { count: 0, byExtension: {}, sample: [] });
    entry.count += 1;
    const extension = extensionOf(file) || "(none)";
    entry.byExtension[extension] = (entry.byExtension[extension] ?? 0) + 1;
    if (entry.sample.length < 25) entry.sample.push(file);
  };
  let accounted = 0;
  for (const file of parts.listing.all) {
    if (scanned.has(file)) accounted += 1;
    else if (failedFiles.has(file)) skip("scan failed (see coverage.failures)", file);
    else if (parts.ignoredDir.test(file)) skip("ignored directory (dependencies, build output, VCS)", file);
    else if (secretNames.has(file) || parts.secretOrKey(file)) skip("secret or key file name: never opened", file);
    else if (extensionOf(file) in parts.notRead) skip(`not read: ${parts.notRead[extensionOf(file)]} is outside the candidate scan's file types`, file);
    else skip("not read: not a text type the candidate scan reads (binary, media or other)", file);
  }
  const perLanguage: Record<string, NotCovered> = {};
  const candidatesByFile = new Map(text.outputs.map((output) => [output.file, output.candidates.length]));
  for (const file of scanned) {
    const extension = extensionOf(file);
    if (!(extension in parts.notCovered)) continue;
    const entry = (perLanguage[extension] ??= { language: parts.notCovered[extension]!, files: 0, filesWithCandidates: 0, candidates: 0, semantics: "not covered: regex candidates only, no symbol, dataflow or call-graph lookups" });
    entry.files += 1;
    const n = candidatesByFile.get(file) ?? 0;
    if (n) {
      entry.filesWithCandidates += 1;
      entry.candidates += n;
    }
  }
  const lookupStatus = (use: Use) => use.resolution.status;
  const rustHow = (use: RustUse) => (use.proposed === "rejected" ? "rejected: method of this repository" : use.typeEvidence.how.split(":")[0]!.replace(/ → .*$/, "").replace(/;.*$/, ""));
  const rustReads = headers.filter((header) => header.lang === "rust" && header.role === "read") as (RustHeader & { lang: string })[];
  const emits = headers.filter((header) => header.role === "emit") as (HeaderFact & { lang: string })[];

  const used = new Set<string>();
  for (const output of jsLike) for (const name of output.models ?? []) used.add(name);
  for (const output of rust.outputs) for (const name of output.models) used.add(name);
  const notModeled = tally([...jsLike.flatMap((output) => (output.notModeled ?? []).map((entry) => ({ key: entry.module, file: output.file, line: entry.line }))), ...rust.outputs.flatMap((output) => output.notModeled.map((entry) => ({ key: `crate ${entry.crate}`, file: output.file, line: entry.line })))]);
  const notInApiTable = tally(jsLike.flatMap((output) => (output.notInApiTable ?? []).map((entry) => ({ key: entry.api, file: output.file, line: entry.line }))));

  return JSON.parse(
    JSON.stringify({
      schema: "pqc-audit/2",
      scanner: parts.scanner,
      scope: parts.scope,
      params: parts.params,
      inventory: { note: "Candidate locations only (regex). Absence of a match is not evidence of absence.", byPattern, candidates, secretFilesNotOpened: parts.listing.found },
      observations: { uses, rustUses, commands, rustImports, lookalikes, markers },
      headers,
      coverage: {
        files: {
          listed: parts.listing.all.length,
          scannedForCandidates: accounted,
          skipped: Object.fromEntries(Object.entries(skipped).sort()),
          accountedFor: accounted + Object.values(skipped).reduce((n, entry) => n + entry.count, 0),
          withSemanticFacts: { typescript: parts.typescript.outputs.length, tsx: parts.tsx.outputs.length, javascript: parts.javascript.outputs.length, rust: rust.outputs.length },
        },
        notCovered: Object.values(perLanguage).sort((a, b) => (a.language < b.language ? -1 : 1)),
        candidateFiles: text.outputs.filter((output) => output.candidates.length).length,
        filesScanned: text.outputs.length,
        suppressed: text.outputs.reduce((n, output) => n + output.suppressed, 0),
        failures: { inventory: text.failures, typescript: [...parts.typescript.failures, ...parts.tsx.failures], javascript: parts.javascript.failures, rust: rust.failures },
        graph: {
          "symbols.definition (callee)": count(uses, lookupStatus),
          "dataflow (algorithm value)": count(uses.filter((use) => use.algorithmSource.trace), (use) => use.algorithmSource.trace!.status),
          "dataflow (key origin)": count(uses.filter((use) => use.algorithmSource.keyOrigin), () => "resolved"),
          "dataflow (signed payload)": count(uses.filter((use) => use.payload), (use) => use.payload!.status.split(":")[0]!),
          "callGraph.callers + entryPoints (reach)": count(uses.filter((use) => use.reach), (use) => `${use.reach!.status.split(":")[0]}${use.reach!.functions.some((fn) => fn.entryPoint.length) ? "+entry-point" : ""}`),
          "header emit → signer link": count(emits, (header) => `${header.link?.status ?? "none"} via ${header.link?.how?.split(" ")[0] ?? "-"}`),
          "rust use decided by": count(rustUses, rustHow),
          "rust types.typeOf (method receiver)": count(rustUses.filter((use) => use.method), (use) => (use.typeEvidence.probes.typeOf ?? "not-run").split(":")[0]!),
          "rust symbols.definition (method receiver)": count(rustUses.filter((use) => use.method), (use) => (use.typeEvidence.probes.definition ?? "not-run").split(":")[0]!),
          "rust symbols.definition (header constant)": count(rustReads, (header) => header.definition?.status ?? "-"),
          "rust callGraph.callees (header read → verify)": count(rustReads, (header) => header.link?.status?.split(":")[0] ?? "-"),
          "command lines (text match, no semantic lookup)": count(commands, (command) => command.tool),
          "lookalikes (name matched, nothing resolved; listed, not reported)": count(lookalikes, (item) => `${item.lang} ${item.name}`),
        },
        rustProbes,
        languagesSkipped: [parts.params.ts.length ? null : "typescript", parts.params.tsx.length ? null : "tsx", parts.params.js.length ? null : "javascript", parts.params.rust.length ? null : "rust"].filter(Boolean),
        notRun: parts.notRun,
        models: {
          used: [...used].sort(),
          notModeled: notModeled.map(([module, entry]) => ({ module, files: entry.files.size, sample: entry.sample })),
          notInApiTable: notInApiTable.map(([api, entry]) => ({ api, count: entry.count, sample: entry.sample })),
        },
      },
    }),
  ) as AuditOutput;
}
