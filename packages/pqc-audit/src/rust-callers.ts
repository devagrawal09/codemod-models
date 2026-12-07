import type { SgNode } from "codemod/ast-grep";
import { callGraph } from "codemod/semantic";
import { rustCallToken, type RustUse } from "@codemod-models/crypto-inventory-1";

const MAX_CALLERS = 32;
const MAX_SINKS = 32;
const pos = (node: SgNode) => ({
  file: node.getRoot().relativeFilename(),
  line: node.range().start.line + 1,
  column: node.range().start.column + 1,
});
const key = (site: { line: number; column?: number }) => `${site.line}:${site.column}`;
const siteKey = (site: { file: string; line: number; column?: number }) => `${site.file}:${key(site)}`;

/** One resolved hop from classified crate calls in this file. No algorithm or runtime reach is inferred. */
export function rustCallers(root: SgNode, uses: readonly RustUse[]): RustUse[] {
  const seeds = new Map(uses.filter((use) => use.operation !== "other"
    && (use.operation !== "tls-config" || use.protocol === "TLS")
    && use.typeEvidence.crate && use.column && !use.localCaller && !use.traitSinks
    && (use.proposed === "confirmable" || use.proposed === "needs_validation"))
    .map((use) => [siteKey(use), use]));
  if (!seeds.size) return [];

  const helpers = new Map<string, { fn: SgNode; sinks: RustUse[] }>();
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const use = seeds.get(siteKey(pos(rustCallToken(call))));
    if (!use) continue;
    const owner = call.ancestors().find((node) => ["function_item", "closure_expression", "async_block"].includes(String(node.kind())));
    if (owner?.kind() !== "function_item") continue; // An uninvoked closure or future isn't the function body.
    const helper = helpers.get(owner.key()) ?? { fn: owner, sinks: [] };
    helper.sinks.push(use);
    helpers.set(owner.key(), helper);
  }

  const usesAtCallers: RustUse[] = [];
  const graph = callGraph("rust");
  for (const { fn, sinks } of helpers.values()) {
    const name = fn.field("name")?.text();
    if (!name || sinks.length > MAX_SINKS) continue;
    const byOperation = new Map<string, RustUse[]>();
    for (const sink of sinks) {
      const group = byOperation.get(sink.operation) ?? [];
      group.push(sink);
      byOperation.set(sink.operation, group);
    }
    const target = pos(fn);
    const seen = new Set<string>();
    for (const edge of (graph.callers.get(fn) ?? []).slice(0, MAX_CALLERS)) {
      if (edge.via !== "direct" && edge.via !== "method") continue;
      const { site } = edge;
      if (site.kind() !== "call_expression") continue;
      const caller = site.ancestors().find((node) => node.kind() === "function_item");
      if (caller?.equals(fn)) continue;
      // Verify that the site's resolved edge is to this particular helper, not a name match
      // or an ambiguous method dispatch. `callees` accepts the exact call node.
      const callees = (graph.callees.get(site) ?? []).filter((hit) => hit.site.equals(site));
      if (callees.length !== 1 || !callees[0]!.node.equals(fn)) continue;
      const at = pos(rustCallToken(site));
      const id = siteKey(at);
      if (seen.has(id)) continue;
      seen.add(id);
      let callee = site.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      const token = callee?.field("field") ?? callee?.field("name") ?? (callee?.kind() === "identifier" ? callee : null);
      const called = token?.text() ?? name;
      for (const [operation, group] of byOperation) {
        const first = group[0]!;
        usesAtCallers.push({
          ...at,
          api: called,
          what: `${called}(..)`,
          method: callee?.kind() === "field_expression" ? called : null,
          inFunction: caller?.field("name")?.text() ?? "<module>",
          operation,
          family: "unknown",
          algorithm: null,
          parameters: null,
          key_bits: null,
          function: operation === "tls-config" ? "key_exchange" : group.every((sink) => sink.function === first.function) ? first.function : "other",
          protocol: group.every((sink) => sink.protocol === first.protocol) ? first.protocol : null,
          typeEvidence: { how: `callGraph(rust) resolves this call to local helper ${name}`, crate: null, type: null, probes: {} },
          proposed: "needs_validation",
          blockers: ["The helper body contains this operation; the call does not prove which branch runs or which algorithm is used"],
          localCaller: { target, sinks: group.map(({ file, line, column, api }) => ({ file, line, column, api })) },
        });
      }
    }
  }
  return usesAtCallers;
}

/** Cross-file callers must also be inside the Rust pass selector. */
export function scopedRustScans<T extends {
  readonly file: string;
  readonly uses: readonly { readonly file: string; readonly line: number; readonly column?: number; readonly operation: string; readonly localCaller?: unknown; readonly traitSinks?: readonly unknown[] }[];
  readonly lookalikes: readonly { readonly file: string; readonly line: number; readonly column?: number }[];
}>(scans: readonly T[]) {
  const scanned = new Set(scans.map(({ file }) => file));
  const callSites = new Set<string>();
  const exactOperations = new Set<string>();
  for (const { uses } of scans) {
    for (const use of uses) {
      if (!scanned.has(use.file)) continue;
      if (use.traitSinks || use.localCaller) callSites.add(siteKey(use));
      if (use.localCaller) exactOperations.add(`${siteKey(use)}:${use.operation}`);
    }
  }
  return scans.map((scan) => ({
    ...scan,
    uses: scan.uses.filter((use) => scanned.has(use.file)
      && !(use.traitSinks && exactOperations.has(`${siteKey(use)}:${use.operation}`))) as T["uses"],
    lookalikes: scan.lookalikes.filter((item) => !callSites.has(siteKey(item))) as T["lookalikes"],
  }));
}
