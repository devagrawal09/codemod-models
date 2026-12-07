import type { SgNode } from "codemod/ast-grep";
import { callGraph, dataflow, symbols } from "codemod/semantic";
import { rustCallToken, type RustUse } from "@codemod-models/crypto-inventory-1";

const MAX_CALLERS = 32;
const MAX_SINKS = 32;
const MAX_HOPS = 4;
const MAX_FORWARDED_CALLS = 128;
const pos = (node: SgNode) => ({
  file: node.getRoot().relativeFilename(),
  line: node.range().start.line + 1,
  column: node.range().start.column + 1,
});
const key = (site: { line: number; column?: number }) => `${site.line}:${site.column}`;
const siteKey = (site: { file: string; line: number; column?: number }) => `${site.file}:${key(site)}`;
const ownerOf = (call: SgNode) => call.ancestors().find((node) => ["function_item", "closure_expression", "async_block"].includes(String(node.kind())));
type Caller = NonNullable<RustUse["localCaller"]>;
type EvidenceSite = Caller["sinks"][number];
type Projection = { use: RustUse; site: SgNode };
const evidenceSite = ({ file, line, column, api }: EvidenceSite): EvidenceSite => ({ file, line, ...(column === undefined ? {} : { column }), api });

/** Bounded, intraprocedural: does this call's result contribute to the enclosing return? */
function forwardsResult(call: SgNode, owner: SgNode, uses: ReturnType<typeof dataflow>["uses"]): boolean {
  const work = [call];
  const seen = new Set([call.key()]);
  for (let i = 0; i < work.length && i < 96; i++) {
    for (const { node } of uses.get(work[i]!) ?? []) {
      if (node.equals(owner)) return true;
      if (seen.size >= 96 || seen.has(node.key()) || !ownerOf(node)?.equals(owner)) continue;
      seen.add(node.key());
      work.push(node);
    }
  }
  return false;
}

/** A parsed certificate cannot be the success value of a text-returning helper. */
function returnsText(owner: SgNode): boolean {
  try {
    let type = owner.field("return_type");
    while (type?.kind() === "generic_type") {
      const container = type.field("type");
      if (!container || !/^(?:(?:std|core)::(?:result::Result|option::Option)|Result|Option)$/.test(container.text())) return false;
      if (!container.text().includes("::") && symbols("rust").definition.get(container)?.length) return false; // May be locally redefined.
      type = type.field("type_arguments")?.children().find((node) => node.isNamed()) ?? null;
    }
    if (type?.kind() === "reference_type") type = type.field("type");
    if (!type) return false;
    if (/^(?:str|(?:std|alloc)::string::String)$/.test(type.text())) return true;
    return type.text() === "String" && !symbols("rust").definition.get(type)?.length;
  } catch {
    return false;
  }
}

/** Exact local calls into modeled operations, including bounded chains of result-forwarding helpers. */
export function rustCallers(root: SgNode, uses: readonly RustUse[], projections: readonly Projection[] = []): RustUse[] {
  const seeds = new Map(uses.filter((use) => use.operation !== "other"
    && (use.operation !== "tls-config" || use.protocol === "TLS")
    && use.typeEvidence.crate && use.column && !use.localCaller && !use.traitSinks
    && (use.proposed === "confirmable" || use.proposed === "needs_validation"))
    .map((use) => [siteKey(use), use]));
  if (!seeds.size && !projections.length) return [];

  const helpers = new Map<string, { fn: SgNode; seeds: Projection[] }>();
  function seed(use: RustUse, site: SgNode) {
    const owner = ownerOf(site);
    if (owner?.kind() !== "function_item") return; // An uninvoked closure or future isn't the function body.
    const helper = helpers.get(owner.key()) ?? { fn: owner, seeds: [] };
    helper.seeds.push({ use, site });
    helpers.set(owner.key(), helper);
  }
  if (seeds.size) {
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const use = seeds.get(siteKey(pos(rustCallToken(call))));
      if (use) seed(use, call);
    }
  }
  for (const { use, site } of projections) seed(use, site);

  const graph = callGraph("rust");
  const callsByFn = new Map<string, SgNode[]>();
  const forwards = new Map<string, boolean>();
  let flow: ReturnType<typeof dataflow>["uses"] | undefined;
  function forwarded(site: SgNode, caller: SgNode): boolean {
    const id = site.key();
    const cached = forwards.get(id);
    if (cached !== undefined) return cached;
    let result = false;
    try {
      result = forwardsResult(site, caller, flow ??= dataflow("rust").uses);
    } catch {
      // Exact first-hop attribution does not depend on dataflow.
    }
    forwards.set(id, result);
    return result;
  }
  function callersOf(fn: SgNode): SgNode[] {
    const cached = callsByFn.get(fn.key());
    if (cached) return cached;
    const sites: SgNode[] = [];
    const seen = new Set<string>();
    for (const edge of (graph.callers.get(fn) ?? []).slice(0, MAX_CALLERS)) {
      if (edge.via !== "direct" && edge.via !== "method") continue;
      const { site } = edge;
      if (site.kind() !== "call_expression") continue;
      // Verify that the site's resolved edge is to this particular helper, not a name match
      // or an ambiguous method dispatch. `callees` accepts the exact call node.
      const callees = (graph.callees.get(site) ?? []).filter((hit) => hit.site.equals(site));
      if (callees.length !== 1 || !callees[0]!.node.equals(fn)) continue;
      if (seen.has(site.key())) continue;
      seen.add(site.key());
      sites.push(site);
    }
    callsByFn.set(fn.key(), sites);
    return sites;
  }

  type Work = {
    fn: SgNode;
    operations: Map<string, { uses: RustUse[]; sinks: EvidenceSite[]; dispatch?: EvidenceSite }>;
    via: EvidenceSite[];
    visited: ReadonlySet<string>;
  };
  const work: Work[] = [];
  for (const { fn, seeds } of helpers.values()) {
    if (seeds.length > MAX_SINKS) continue;
    const operations: Work["operations"] = new Map();
    for (const { use } of seeds) {
      if (use.operation === "cert-parse" && returnsText(fn)) continue;
      const group = operations.get(use.operation) ?? { uses: [], sinks: [] };
      // Prefer direct evidence and otherwise keep one trace through a particular dispatch.
      if (use.traitSinks && group.uses.length) continue;
      group.uses.push(use);
      group.sinks.push(...(use.traitSinks ?? [use]));
      if (use.traitSinks) group.dispatch = use;
      operations.set(use.operation, group);
    }
    work.push({ fn, operations, via: [], visited: new Set([fn.key()]) });
  }
  const findings = new Map<string, RustUse>();
  const directlyModeled = new Set(uses.map((use) => `${siteKey(use)}:${use.operation}`));
  let remaining = MAX_FORWARDED_CALLS;
  for (const { fn, operations, via, visited } of work) {
    const name = fn.field("name")?.text();
    if (!name) continue;
    for (const site of callersOf(fn)) {
      const caller = ownerOf(site);
      if (caller && visited.has(caller.key())) continue;
      const at = pos(rustCallToken(site));
      const target = pos(fn);
      let callee = site.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      const called = (callee?.field("field") ?? callee?.field("name") ?? callee)?.text() ?? name;
      for (const [operation, { uses: group, sinks, dispatch }] of operations) {
        const id = `${siteKey(at)}:${operation}`;
        if (findings.has(id) || directlyModeled.has(id)) continue;
        const first = group[0]!;
        const trace = dispatch ? [...via, evidenceSite(dispatch)] : via;
        findings.set(id, {
          ...at,
          api: called,
          what: `${called}(..)`,
          method: callee?.kind() === "field_expression" ? called : null,
          inFunction: site.ancestors().find((node) => node.kind() === "function_item")?.field("name")?.text() ?? "<module>",
          operation,
          family: "unknown",
          algorithm: null,
          parameters: null,
          key_bits: null,
          function: operation === "tls-config" ? "key_exchange" : group.every((sink) => sink.function === first.function) ? first.function : "other",
          protocol: group.every((sink) => sink.protocol === first.protocol) ? first.protocol : null,
          typeEvidence: { how: `callGraph(rust) resolves this call to local helper ${name}${via.length ? "; dataflow links intermediate results to helper returns" : ""}${dispatch ? "; the trait dispatch has a modeled workspace implementation" : ""}`, crate: null, type: null, probes: {} },
          proposed: "needs_validation",
          blockers: ["The helper chain links to this operation; the call does not prove which branch runs or which algorithm is used"],
          localCaller: { target, ...(trace.length ? { via: trace } : {}), sinks: sinks.slice(0, MAX_SINKS).map(evidenceSite) },
        });
      }
      // Finding the operation in a body is enough for the first hop. Beyond that require a
      // value carried out of the intermediate helper; don't lift discarded calls or callbacks.
      if (remaining > 0 && via.length + 1 < MAX_HOPS && caller?.kind() === "function_item"
          && callersOf(caller).length && forwarded(site, caller)) {
        // Dataflow can cross a call that transforms the value (e.g. a certificate
        // hash). Keep the parse at its actual site, not callers of the text helper.
        const forwardedOperations = operations.has("cert-parse") && returnsText(caller) ? new Map(operations) : operations;
        if (forwardedOperations !== operations) forwardedOperations.delete("cert-parse");
        if (!forwardedOperations.size) continue;
        remaining--;
        work.push({ fn: caller, operations: forwardedOperations, via: [{ ...at, api: called }, ...via], visited: new Set([...visited, caller.key()]) });
      }
    }
  }
  return [...findings.values()];
}

/** Cross-file callers must also be inside the Rust pass selector. */
export function scopedRustScans<T extends {
  readonly file: string;
  readonly uses: readonly { readonly file: string; readonly line: number; readonly column?: number; readonly operation: string; readonly localCaller?: { readonly via?: readonly { readonly file: string }[] }; readonly traitSinks?: readonly unknown[] }[];
  readonly lookalikes: readonly { readonly file: string; readonly line: number; readonly column?: number }[];
}>(scans: readonly T[]) {
  const scanned = new Set(scans.map(({ file }) => file));
  type Use = T["uses"][number];
  const available = (use: Use) => scanned.has(use.file) && (use.localCaller?.via ?? []).every((hop) => scanned.has(hop.file));
  const operationKey = (use: Use) => `${siteKey(use)}:${use.operation}`;
  const callSites = new Set<string>();
  const exactOperations = new Set<string>();
  const shortest = new Map<string, Use>();
  const depth = (use: Use) => use.localCaller ? 1 + (use.localCaller.via?.length ?? 0) : 0;
  for (const { uses } of scans) {
    for (const use of uses) {
      if (!available(use)) continue;
      if (use.traitSinks || use.localCaller) callSites.add(siteKey(use));
      if (use.localCaller) exactOperations.add(operationKey(use));
      if (!use.traitSinks) {
        const id = operationKey(use);
        const best = shortest.get(id);
        if (!best || depth(use) < depth(best)) shortest.set(id, use);
      }
    }
  }
  return scans.map((scan) => ({
    ...scan,
    uses: scan.uses.filter((use) => available(use)
      && !(use.traitSinks && exactOperations.has(operationKey(use)))
      && (!use.localCaller?.via || shortest.get(operationKey(use)) === use)) as T["uses"],
    lookalikes: scan.lookalikes.filter((item) => !callSites.has(siteKey(item))) as T["lookalikes"],
  }));
}
