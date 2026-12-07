import type { SgNode } from "codemod/ast-grep";
import { callGraph } from "codemod/semantic";
import { rustCallToken, type RustUse } from "@codemod-models/crypto-inventory-1";

const pos = (node: SgNode) => ({
  file: node.getRoot().relativeFilename(),
  line: node.range().start.line + 1,
  column: node.range().start.column + 1,
});
const siteKey = ({ file, line, column }: { file: string; line: number; column?: number }) => `${file}:${line}:${column}`;
const operations = new Set(["sign", "verify", "keygen", "key-import", "key-export", "key-agreement", "kem", "encrypt", "decrypt"]);
const traitOf = (fn: SgNode) => {
  const impl = fn.kind() === "function_item" ? fn.parent()?.parent() : null;
  return impl?.kind() === "impl_item" ? impl.field("trait")?.text() : null;
};

type Projection = { use: RustUse; site: SgNode };
export type TraitSink = Pick<RustUse, "file" | "line" | "column" | "api" | "operation" | "function" | "typeEvidence" | "proposed">;

/**
 * One hop from a modeled sink in a trait impl. A `via: type` edge names a possible in-workspace
 * target, not the actual impl or a concrete receiver type. Summarize all scanned implementations
 * before looking up the merged candidates. An unmodeled candidate is not evidence against an
 * operation in another reachable implementation. Report compatible modeled evidence only,
 * without copying any implementation's algorithm.
 */
export function rustTraitCallers(files: Iterable<{ root: SgNode; uses: readonly TraitSink[] }>): Projection[] {
  const impls = new Map<string, { fn: SgNode; trait: string; uses: TraitSink[] }>();
  const seen = new Set<string>();
  for (const { root, uses } of files) {
    const sinks = new Map(uses.filter((use) => operations.has(use.operation) && use.typeEvidence.crate
      && use.proposed !== "rejected" && use.proposed !== "out_of_scope").map((use) => [siteKey(use), use]));
    for (const use of uses) if (use.typeEvidence.crate) seen.add(siteKey(use));
    if (!sinks.size) continue;
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const use = sinks.get(siteKey(pos(rustCallToken(call))));
      if (!use) continue;
      const fn = call.ancestors().find((node) => /^(function_item|closure_expression|async_block)$/.test(String(node.kind())));
      if (!fn) continue;
      const trait = traitOf(fn);
      if (!trait) continue;
      const summary = impls.get(fn.key()) ?? { fn, trait, uses: [] };
      summary.uses.push(use);
      impls.set(fn.key(), summary);
    }
  }

  if (!impls.size) return [];
  const graph = callGraph("rust");
  const extra: Projection[] = [];
  for (const { fn, trait } of impls.values()) {
    const callers = graph.callers.get(fn) ?? [];
    for (const { via, site } of callers.slice(0, 32)) {
      // Plain method edges to an inherent method aren't trait dispatch. The exact qualified
      // trait form is safe to attribute too (e.g. <Key as Signer>::sign).
      const callee = site.field("function");
      const qualified = callee?.kind() === "scoped_identifier" && /^\s*<[^]*\bas\b/.test(callee.text());
      if (site.kind() !== "call_expression" || (via !== "type" && !(via === "method" && qualified))) continue;
      const at = pos(rustCallToken(site));
      const key = siteKey(at);
      if (seen.has(key)) continue;
      const edges = (graph.callees.get(site) ?? []).filter((edge) => edge.site.equals(site));
      if (!edges.length || edges.length > 8 || !edges.some((edge) => edge.node.equals(fn))) continue;
      // Check exact dispatch edges, not written trait names: the same trait can be imported,
      // qualified, or aliased differently in each implementation file.
      if (edges.some(({ node, via }) => !traitOf(node) || (via !== "type" && !(via === "method" && qualified)))) continue;
      const evidence = edges.flatMap(({ node }) => impls.get(node.key())?.uses ?? []);
      const representative = evidence[0];
      if (!representative || evidence.length > 16 || evidence.some((use) => use.operation !== representative.operation)) continue;
      // A generic key parser/exporter can prove the operation without knowing what the key
      // is used for. Only a different classified role conflicts with a known role.
      const roles = new Set(evidence.map((use) => use.function).filter((role) => role !== "other"));
      if (roles.size > 1) continue;
      const method = fn.field("name")?.text();
      if (!method) continue;
      const owner = site.ancestors().find((node) => node.kind() === "function_item");
      if (edges.some((edge) => edge.node.equals(owner ?? site))) continue;
      seen.add(key);
      const use: RustUse = {
        ...at, api: `${trait}::${method}`, operation: representative.operation, what: `${method}(..)`,
        method, inFunction: owner?.field("name")?.text() ?? "<module>", function: roles.values().next().value ?? "other",
        family: "unknown", algorithm: null, parameters: null, key_bits: null, protocol: null,
        typeEvidence: { how: `callGraph(rust) links trait dispatch to classified operations in workspace implementations`, crate: null, type: trait, probes: { dispatch: via } },
        proposed: "needs_validation",
        blockers: ["A workspace implementation contains this operation; dispatch does not prove the runtime implementation, algorithm or branch taken"],
        traitSinks: evidence.map(({ file, line, api }) => ({ file, line, api })),
      };
      extra.push({ use, site });
    }
  }
  return extra;
}
