import type { SgNode } from "codemod/ast-grep";
import { callGraph, dataflow, symbols } from "codemod/semantic";
import { rustAssertOperand } from "./test-context.ts";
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
const isAsync = (fn: SgNode) => Boolean(fn.children().find((child) =>
  child.kind() === "function_modifiers" && /\basync\b/.test(child.text())));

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

/** Exact local calls into modeled operations, including bounded chains of result-forwarding helpers. */
export function rustCallers(root: SgNode, uses: readonly RustUse[], projections: readonly Projection[] = []): RustUse[] {
  const seeds = new Map(uses.filter((use) => use.operation !== "other"
    && (use.operation !== "tls-config" || use.protocol === "TLS")
    && use.typeEvidence.crate && use.column && !use.localCaller && !use.traitSinks
    && (use.proposed === "confirmable" || use.proposed === "needs_validation"))
    .map((use) => [siteKey(use), use]));
  if (!seeds.size && !projections.length) return [];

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
  function exactCallee(site: SgNode): SgNode | undefined {
    // Callback edges describe separate operands, not additional callees of the invocation.
    const hits = (graph.callees.get(site) ?? []).filter((hit) => hit.site.equals(site) && hit.via !== "callback");
    if (hits.length !== 1 || (hits[0]!.via !== "direct" && hits[0]!.via !== "method")) return;
    const fn = hits[0]!.node;
    if (fn.kind() !== "function_item") return;
    if (isAsync(fn) && !site.parent()?.is("await_expression")) return; // Constructing a future is not executing it.
    return fn;
  }

  type Bridge = { fn: SgNode; site: SgNode; evidence: EvidenceSite };
  const bridges = new Map<string, Bridge | null>();
  function invokedClosure(closure: SgNode): Bridge | null {
    const id = closure.key();
    if (bridges.has(id)) return bridges.get(id)!;
    bridges.set(id, null);
    if (/^\s*async\b/.test(closure.text())) return null;
    const args = closure.parent();
    const site = args?.parent();
    if (args?.kind() !== "arguments" || site?.kind() !== "call_expression") return null;
    const owner = ownerOf(site);
    if (owner?.kind() !== "function_item") return null;
    const target = exactCallee(site);
    if (!target || !graph.callees.get(site)?.some((hit) =>
      hit.via === "callback" && hit.site.equals(site) && hit.node.equals(closure))) return null;

    const bindings = (dataflow("rust").calls.get(closure) ?? []).filter(({ node, crossing, kind }) =>
      crossing === "into" && kind === "parameter" && node.kind() === "identifier" && ownerOf(node)?.equals(target));
    if (bindings.length !== 1) return null;
    const binding = bindings[0]!.node;
    const definition = symbols("rust").definition;
    // A callback graph edge may just be registration/escape (e.g. a returned acceptor).
    // Require a direct invocation of this exact parameter in the callee's running body,
    // and that the invocation contributes to its return, not to a deferred handler.
    const invoked = target.field("body")?.findAll({ rule: { kind: "call_expression" } }).some((call) => {
      const callee = call.field("function");
      if (callee?.kind() !== "identifier" || callee.text() !== binding.text() || !ownerOf(call)?.equals(target)) return false;
      const defs = definition.get(callee) ?? [];
      return defs.length === 1 && defs[0]!.node.equals(binding) && forwarded(call, target);
    });
    if (!invoked) return null;
    const token = rustCallToken(site);
    const bridge = { fn: owner, site, evidence: { ...pos(token), api: token.text() } };
    bridges.set(id, bridge);
    return bridge;
  }

  const helpers = new Map<string, { fn: SgNode; seeds: RustUse[]; bridge?: EvidenceSite }>();
  function seed(use: RustUse, site: SgNode) {
    const owner = ownerOf(site);
    const bridge = owner?.kind() === "closure_expression" ? invokedClosure(owner) : null;
    const fn = bridge?.fn ?? owner;
    if (fn?.kind() !== "function_item") return;
    // Don't combine sinks from different callback paths under a single bridge.
    const id = bridge ? `${fn.key()}:${bridge.site.key()}` : fn.key();
    const helper = helpers.get(id) ?? { fn, seeds: [], bridge: bridge?.evidence };
    helper.seeds.push(use);
    helpers.set(id, helper);
  }
  if (seeds.size) {
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const use = seeds.get(siteKey(pos(rustCallToken(call))));
      if (use) seed(use, call);
    }
  }
  for (const { use, site } of projections) seed(use, site);
  if (!helpers.size) return [];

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
      if (!exactCallee(site)?.equals(fn)) continue;
      if (seen.has(site.key())) continue;
      seen.add(site.key());
      sites.push(site);
    }
    callsByFn.set(fn.key(), sites);
    return sites;
  }
  let assertions: Map<string, SgNode[]> | undefined;
  function assertedInTest(fn: SgNode): SgNode[] {
    if (!assertions) {
      assertions = new Map();
      const definition = symbols("rust").definition;
      for (const macro of root.findAll({ rule: { kind: "macro_invocation" } })) {
        const token = rustAssertOperand(macro);
        if (!token || ownerOf(token)?.kind() !== "function_item") continue;
        // The prelude macro can lack a definition in an offline workspace. A resolved
        // local macro is not proof that this argument gets evaluated.
        const mac = macro.field("macro")!;
        if (definition.get(mac)?.length) continue;
        const defs = definition.get(token) ?? [];
        if (defs.length !== 1 || defs[0]!.node.kind() !== "identifier"
            || defs[0]!.node.getRoot().relativeFilename() !== root.getRoot().relativeFilename()) continue;
        const target = defs[0]!.node.parent();
        if (target?.kind() !== "function_item" || !target.field("name")?.equals(defs[0]!.node) || isAsync(target)) continue;
        const sites = assertions.get(target.key()) ?? [];
        if (sites.length < MAX_CALLERS) sites.push(token);
        assertions.set(target.key(), sites);
      }
    }
    return assertions.get(fn.key()) ?? [];
  }

  type Work = {
    fn: SgNode;
    operations: Map<string, { uses: RustUse[]; sinks: EvidenceSite[]; dispatch?: EvidenceSite }>;
    via: EvidenceSite[];
    bridge?: EvidenceSite;
    viaCallback: boolean;
    visited: ReadonlySet<string>;
  };
  const work: Work[] = [];
  for (const { fn, seeds, bridge } of helpers.values()) {
    if (seeds.length > MAX_SINKS) continue;
    const operations: Work["operations"] = new Map();
    for (const use of seeds) {
      const group = operations.get(use.operation) ?? { uses: [], sinks: [] };
      // Prefer direct evidence and otherwise keep one trace through a particular dispatch.
      if (use.traitSinks && group.uses.length) continue;
      group.uses.push(use);
      group.sinks.push(...(use.traitSinks ?? [use]));
      if (use.traitSinks) group.dispatch = use;
      operations.set(use.operation, group);
    }
    work.push({ fn, operations, via: [], bridge, viaCallback: Boolean(bridge), visited: new Set([fn.key()]) });
  }
  const findings = new Map<string, RustUse>();
  const directlyModeled = new Set(uses.map((use) => `${siteKey(use)}:${use.operation}`));
  let remaining = MAX_FORWARDED_CALLS;
  for (const { fn, operations, via, bridge: seedBridge, viaCallback, visited } of work) {
    const name = fn.field("name")?.text();
    if (!name) continue;
    for (const site of [...callersOf(fn), ...assertedInTest(fn)]) {
      const caller = ownerOf(site);
      if (caller && visited.has(caller.key())) continue;
      const isAssertion = site.kind() === "identifier";
      const at = pos(isAssertion ? site : rustCallToken(site));
      const target = pos(fn);
      let callee = isAssertion ? site : site.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      const called = (callee?.field("field") ?? callee?.field("name") ?? callee)?.text() ?? name;
      for (const [operation, { uses: group, sinks, dispatch }] of operations) {
        const id = `${siteKey(at)}:${operation}`;
        if (findings.has(id) || directlyModeled.has(id)) continue;
        const first = group[0]!;
        const trace = [...via, ...(seedBridge ? [seedBridge] : []), ...(dispatch ? [evidenceSite(dispatch)] : [])];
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
          ...(isAssertion ? { testContext: true } : {}),
          function: operation === "tls-config" ? "key_exchange" : group.every((sink) => sink.function === first.function) ? first.function : "other",
          protocol: group.every((sink) => sink.protocol === first.protocol) ? first.protocol : null,
          typeEvidence: { how: `${isAssertion ? "symbols(rust) resolves this test assertion operand" : "callGraph(rust) resolves this call"} to local helper ${name}${via.length ? "; dataflow links intermediate results to helper returns" : ""}${viaCallback ? "; the callback argument reaches an invoked parameter" : ""}${dispatch ? "; the trait dispatch has a modeled workspace implementation" : ""}`, crate: null, type: null, probes: {} },
          proposed: "needs_validation",
          blockers: ["The helper chain links to this operation; the call does not prove which branch runs or which algorithm is used"],
          localCaller: { target, ...(trace.length ? { via: trace } : {}), sinks: sinks.slice(0, MAX_SINKS).map(evidenceSite) },
        });
      }
      // Finding the operation in a body is enough for the first hop. Beyond that require a
      // value carried out of the intermediate helper; don't lift discarded calls or callbacks.
      if (isAssertion || remaining <= 0 || !caller) continue;
      const bridge = caller.kind() === "closure_expression" ? invokedClosure(caller) : null;
      const outer = bridge?.fn ?? caller;
      const path = [...(bridge ? [bridge.evidence] : []), { ...at, api: called }, ...via];
      if (path.length + Number(Boolean(seedBridge)) < MAX_HOPS && outer.kind() === "function_item"
          && !visited.has(outer.key()) && callersOf(outer).length && forwarded(site, caller)
          && (!bridge || forwarded(bridge.site, outer))) {
        remaining--;
        work.push({ fn: outer, operations, via: path, bridge: seedBridge, viaCallback: viaCallback || Boolean(bridge), visited: new Set([...visited, outer.key()]) });
      }
    }
  }
  return [...findings.values()];
}

/** Cross-file callers must also be inside the Rust pass selector. */
export function scopedRustScans<T extends {
  readonly file: string;
  readonly uses: readonly { readonly file: string; readonly line: number; readonly column?: number; readonly operation: string; readonly localCaller?: { readonly via?: readonly { readonly file: string }[] }; readonly traitSinks?: readonly unknown[]; readonly typeEvidence?: { readonly probes: Readonly<Record<string, string>> } }[];
  readonly lookalikes: readonly { readonly file: string; readonly line: number; readonly column?: number }[];
}>(scans: readonly T[]) {
  const scanned = new Set(scans.map(({ file }) => file));
  type Use = T["uses"][number];
  const available = (use: Use) => scanned.has(use.file) && (use.localCaller?.via ?? []).every((hop) => scanned.has(hop.file));
  const operationKey = (use: Use) => `${siteKey(use)}:${use.operation}`;
  const callSites = new Set<string>();
  const exactOperations = new Set<string>();
  const modeledWorkspaceOperations = new Set<string>();
  const shortest = new Map<string, Use>();
  const depth = (use: Use) => use.localCaller ? 1 + (use.localCaller.via?.length ?? 0) : 0;
  for (const { uses } of scans) {
    for (const use of uses) {
      if (!available(use)) continue;
      if (use.traitSinks || use.localCaller) callSites.add(siteKey(use));
      if (use.localCaller) exactOperations.add(operationKey(use));
      if (!use.localCaller && !use.traitSinks && use.typeEvidence?.probes.workspace === "resolved") {
        modeledWorkspaceOperations.add(operationKey(use));
        callSites.add(siteKey(use));
      }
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
      && !((use.localCaller || use.traitSinks) && modeledWorkspaceOperations.has(operationKey(use)))
      && !(use.traitSinks && exactOperations.has(operationKey(use)))
      && (!use.localCaller?.via || shortest.get(operationKey(use)) === use)) as T["uses"],
    lookalikes: scan.lookalikes.filter((item) => !callSites.has(siteKey(item))) as T["lookalikes"],
  }));
}
