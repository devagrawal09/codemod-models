import type { SgNode } from "codemod/ast-grep";
import { callGraph } from "codemod/semantic";
import { rustCallToken, type RustFileScan, type RustUse } from "@codemod-models/crypto-inventory-1";

const MAX_CALLERS = 32;
const MAX_SINKS = 32;
const pos = (node: SgNode) => ({
  file: node.getRoot().relativeFilename(),
  line: node.range().start.line + 1,
  column: node.range().start.column + 1,
});
const key = (site: { line: number; column?: number }) => `${site.line}:${site.column}`;

/** One direct, resolved hop, seeded only by classified TLS configuration in this file. */
export function rustTlsCallers(root: SgNode, uses: readonly RustUse[]): RustUse[] {
  const tls = new Map(uses.filter((use) => use.operation === "tls-config" && use.protocol === "TLS"
    && use.typeEvidence.crate && use.column && use.proposed !== "out_of_scope" && use.proposed !== "rejected")
    .map((use) => [key(use), use]));
  if (!tls.size) return [];

  const helpers = new Map<string, { fn: SgNode; sinks: RustUse[] }>();
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const use = tls.get(key(pos(rustCallToken(call))));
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
      const id = `${at.file}:${key(at)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      let callee = site.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      const token = callee?.field("field") ?? callee?.field("name") ?? (callee?.kind() === "identifier" ? callee : null);
      const called = token?.text() ?? name;
      usesAtCallers.push({
        ...at,
        api: called,
        what: `${called}(..)`,
        method: callee?.kind() === "field_expression" ? called : null,
        inFunction: caller?.field("name")?.text() ?? "<module>",
        operation: "tls-config",
        family: "unknown",
        algorithm: null,
        parameters: null,
        key_bits: null,
        function: "key_exchange",
        protocol: "TLS",
        typeEvidence: { how: `callGraph(rust) resolves this call to local TLS helper ${name}`, crate: null, type: null, probes: {} },
        proposed: "needs_validation",
        blockers: ["TLS settings are in the helper body; this call does not prove which branch runs or which algorithms the peer negotiates"],
        tlsCaller: { target, sinks: sinks.map(({ file, line, api }) => ({ file, line, api })) },
      });
    }
  }
  return usesAtCallers;
}

/** Cross-file callers must also be inside the Rust pass selector. */
export function scopedRustScans<T extends {
  readonly file: string;
  readonly uses: readonly { readonly file: string; readonly line: number; readonly column?: number; readonly traitSinks?: readonly unknown[] }[];
  readonly lookalikes: readonly { readonly file: string; readonly line: number; readonly column?: number }[];
}>(scans: readonly T[]) {
  const scanned = new Set(scans.map(({ file }) => file));
  const traitSites = new Set(scans.flatMap(({ uses }) => uses.filter((use) => use.traitSinks).map((use) => `${use.file}:${key(use)}`)));
  return scans.map((scan) => ({
    ...scan,
    uses: scan.uses.filter((use) => scanned.has(use.file)) as T["uses"],
    lookalikes: scan.lookalikes.filter((item) => !traitSites.has(`${item.file}:${key(item)}`)) as T["lookalikes"],
  }));
}
