/**
 * The engine half of the Python pass. `extractPython` reads the source; this fills a value the
 * reader left as a name (`algorithm=ALG` assigned in another function) from `symbols("python")`
 * and `dataflow("python")`, then asks `callGraph("python")` and `entryPoints("python")` for reach.
 * If those lookups throw, reach stays unknown. Called from a workflow step, where the lookups exist.
 */
import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, dataflow, entryPoints, symbols } from "codemod/semantic";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { type Extracted, type ExtractedCall, type PyScan, type PyUse, classifyExtracted, extractPython } from "./python.ts";
import { applyPyReceivers } from "./receiver-scan.ts";
import { applyPythonResults } from "./python-results.ts";
import { isTestPath } from "./test-context.ts";
import { vaultSshUses } from "./vault-ssh.ts";

/** Match the reader's opening-paren location, including multi-line chains. */
function callNodes(root: SgNode, extracted: Extracted): Map<ExtractedCall, SgNode> {
  const nodes = new Map<string, SgNode[]>();
  const compact = (text: string) => text.replace(/\s/g, "");
  const key = (line: number, fn: string) => `${line}:${compact(fn)}`;
  for (const node of root.findAll({ rule: { kind: "call" } })) {
    const fn = node.field("function");
    const args = node.field("arguments");
    if (!fn || !args) continue;
    const id = key(args.range().start.line + 1, fn.text());
    const matches = nodes.get(id) ?? [];
    matches.push(node);
    nodes.set(id, matches);
  }
  const matched = new Map<ExtractedCall, SgNode>();
  for (const call of extracted.calls) {
    const node = nodes.get(key(call.line, call.callee))?.shift();
    if (node) matched.set(call, node);
  }
  return matched;
}

const unquote = (text: string): string | null => {
  const body = text.trim();
  const q = body[0];
  if ((q !== "'" && q !== '"') || body.length < 2 || !body.endsWith(q)) return null;
  return body.slice(1, -1);
};

/** A string or integer a dataflow hop lands on, or null. */
function literalOf(node: SgNode): { kind: "string" | "number"; text: string } | null {
  const kind = node.kind();
  if (kind === "string" || kind === "string_content") {
    const text = unquote(node.text()) ?? (kind === "string_content" ? node.text() : null);
    return text === null ? null : { kind: "string", text };
  }
  if (kind === "integer" && /^-?\d+$/.test(node.text())) return { kind: "number", text: node.text() };
  const child = node.children().find((item) => item.isNamed() && (item.kind() === "string" || item.kind() === "integer"));
  return child ? literalOf(child) : null;
}

/**
 * Where a name's value is a literal the reader did not see: the definition, then one dataflow
 * crawl. A failure leaves the reader’s value. Installed packages are not followed.
 */
async function enrich(calls: Map<ExtractedCall, SgNode>): Promise<void> {
  let definition: ReturnType<typeof symbols>["definition"] | null = null;
  let sources: ReturnType<typeof dataflow>["sources"] | null = null;
  try {
    definition = symbols("python").definition;
    sources = dataflow("python").sources;
  } catch {
    return;
  }
  for (const [call, node] of calls) {
    const args = node.field("arguments")?.children().filter((child) => child.isNamed()) ?? [];
    for (const arg of call.args) {
      if (arg.value.kind !== "name") continue;
      const slot = arg.name
        ? args.find((child) => child.kind() === "keyword_argument" && child.field("name")?.text() === arg.name)
        : args.filter((child) => child.kind() !== "keyword_argument")[arg.index ?? -1];
      const value = slot?.kind() === "keyword_argument" ? slot.field("value") : slot;
      if (!value) continue;
      try {
        const reached = await crawl(sources!, value, { maxDepth: 8, maxSteps: 2_000 });
        for (const [reachedNode, edge] of reached) {
          if (edge && edge.kind !== "literal" && reachedNode.kind() !== "string" && reachedNode.kind() !== "integer") continue;
          const literal = literalOf(reachedNode);
          if (literal) {
            arg.value = literal;
            break;
          }
        }
        if (arg.value.kind === "name" && definition) {
          const def = definition.get(value.kind() === "identifier" ? value : value.find({ rule: { kind: "identifier" } }) ?? value)?.[0];
          const parent = def?.node.parent();
          if (parent?.kind() === "assignment") {
            const literal = literalOf(parent.field("right") ?? parent);
            if (literal) arg.value = literal;
          }
        }
      } catch {
        // The reader’s value stands.
      }
    }
  }
}

function fnName(fn: SgNode): string {
  return fn.field("name")?.text() ?? "<anonymous>";
}

/** Callers of the function around each use, when the Python call graph answers. Otherwise unknown. */
async function attachReach(root: SgNode, scan: PyScan): Promise<void> {
  let callers: ReturnType<typeof callGraph>["callers"] | null = null;
  try {
    callers = callGraph("python").callers;
  } catch {
    return;
  }
  let outside: ReturnType<typeof entryPoints> | null = null;
  try {
    outside = entryPoints("python");
  } catch {
    outside = null;
  }
  const byLine = new Map<number, SgNode[]>();
  for (const node of root.findAll({ rule: { kind: "call" } })) {
    // The reader uses the opening paren; receiver and Vault passes use the start.
    const start = node.range().start.line + 1;
    const paren = (node.field("arguments") ?? node).range().start.line + 1;
    for (const line of new Set([start, paren])) {
      const sites = byLine.get(line) ?? [];
      sites.push(node);
      byLine.set(line, sites);
    }
  }
  for (const use of scan.uses) {
    if (use.proposed === "out_of_scope" || use.reach.status === "top-level") continue;
    const sites = byLine.get(use.line) ?? [];
    const call = sites.find((node) => {
      const target = node.field("function");
      return (target?.field("attribute") ?? target)?.text() === use.callee;
    }) ?? sites[0];
    if (!call) continue;
    const fn = call.ancestors().find((node) => node.is("function_definition"));
    if (!fn) {
      use.reach = { status: "top-level", from: "<module>", functions: [], entries: [] };
      continue;
    }
    try {
      const reached = await crawl(callers!, fn, { maxDepth: 6, maxSteps: 5_000 });
      const reasonsOf = (node: SgNode) => (outside ? (outside.get(node) ?? []).map((reason) => `${reason.kind} ${reason.label}`) : []);
      const functions = [];
      const entries: PyUse["reach"]["entries"] = [];
      const tests: PyUse["reach"]["entries"] = [];
      const atTestSite = isTestPath(use.file);
      for (const [node, edge] of reached) {
        const file = node.getRoot().relativeFilename();
        const reason = reasonsOf(node);
        const root = !callers!.get(node)?.length;
        functions.push({
          file,
          line: node.range().start.line + 1,
          name: fnName(node),
          via: edge ? (edge as { via?: string }).via ?? null : null,
          root,
          entryPoint: reason,
        });
        const testRoot = root && isTestPath(file);
        if (!reason.length && !testRoot) continue;
        const chain: { file: string; line: number; name: string; callSite: { file: string; line: number } | null }[] = [];
        let at: SgNode | null = node;
        for (let hops = 0; at && hops < 8; hops++) {
          const edge = reached.get(at) as { from?: SgNode; site?: SgNode } | null | undefined;
          chain.push({
            file: at.getRoot().relativeFilename(),
            line: at.range().start.line + 1,
            name: fnName(at),
            callSite: edge?.site ? { file: edge.site.getRoot().relativeFilename(), line: edge.site.range().start.line + 1 } : null,
          });
          at = edge?.from ?? null;
        }
        if (chain.some((link) => isTestPath(link.file) || (link.callSite && isTestPath(link.callSite.file)))) {
          if (tests.length < 5) tests.push({ reason: reason.length ? reason : ["test caller"], chain });
          continue;
        }
        if (entries.length < 5) entries.push({ reason, chain });
      }
      const callersFound = functions.slice(1);
      const roots = callersFound.filter((item) => item.root);
      const boundaries = roots.length ? roots : callersFound;
      const testOnly = atTestSite || (!entries.length && boundaries.length > 0 && boundaries.every((item) => isTestPath(item.file)));
      use.reach = { status: testOnly ? "test-only" : functions.length > 1 ? "callers-found" : "no-callers", from: fnName(fn), functions: functions.slice(0, 40), entries: testOnly ? tests : entries };
    } catch {
      use.reach = { status: "unknown", from: fnName(fn), functions: [], entries: [] };
    }
  }
}

/**
 * One Python file against the PyPI models. `root` is `parse(file, { language: "python" }).root()`.
 * Returns null when the file has no call into a modeled library. Inert calls still count as
 * model coverage, without adding a finding or an API gap.
 */
export async function scanPython(root: SgNode, source: string, libraries: readonly LibrarySecurity[]): Promise<PyScan | null> {
  const file = root.getRoot().relativeFilename();
  const extracted = extractPython(file, source);
  const nodes = callNodes(root, extracted);
  await enrich(nodes);
  try {
    applyPythonResults(nodes, libraries);
  } catch {
    // A lookup without semantic analysis leaves lexical results in place.
  }
  const scan = classifyExtracted(extracted, libraries);
  const remote = vaultSshUses(file, nodes);
  scan.uses.push(...remote);
  if (remote.length) {
    scan.uses.sort((a, b) => a.line - b.line || a.api.localeCompare(b.api));
    scan.models = [...new Set([...scan.models, ...remote.map((use) => use.resolution.module!)])].sort();
  }
  // symbols/types: a class of this repository is not a finding; a modeled type the reader missed is.
  // A lookup that does not resolve leaves the reader's result.
  try {
    await applyPyReceivers(root, scan, libraries);
  } catch {
    // The reader's result stands.
  }
  await attachReach(root, scan);
  if (!scan.models.length) return null;
  return JSON.parse(JSON.stringify(scan)) as PyScan;
}
