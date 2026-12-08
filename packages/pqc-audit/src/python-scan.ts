/**
 * The engine half of the Python pass. `extractPython` reads the source; this fills a value the
 * reader left as a name (`algorithm=ALG` assigned in another function) from `symbols("python")`
 * and `dataflow("python")`, then asks `callGraph("python")` and `entryPoints("python")` for reach.
 * If those lookups throw, reach stays unknown. Called from a workflow step, where the lookups exist.
 */
import type { SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { callGraph, crawl, dataflow, entryPoints, symbols } from "codemod/semantic";
import { classifyProcessArgv, isPythonProcessLauncher } from "@codemod-models/crypto-cli-1";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { type Extracted, type ExtractedCall, type PyScan, type PyUse, classifyExtracted, extractPython, hasLocalRecord } from "./python.ts";
import { applyPyReceivers } from "./receiver-scan.ts";
import { applyPythonResults, importedFrom } from "./python-results.ts";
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

const constantIn = (text: string, name: string): ReturnType<typeof literalOf> => {
  const escaped = name.replace(/[^\w]/g, "");
  const str = new RegExp(`^${escaped}\\s*(?::[^=\\n]+)?=\\s*(["'])([^"'\\n\\\\]*)\\1\\s*(?:#.*)?$`, "m").exec(text);
  if (str) return { kind: "string", text: str[2]! };
  const num = new RegExp(`^${escaped}\\s*(?::[^=\\n]+)?=\\s*(-?\\d+)\\s*(?:#.*)?$`, "m").exec(text);
  return num ? { kind: "number", text: num[1]! } : null;
};

/**
 * `mod.NAME` or an imported `NAME` whose module `symbols` could not open: Python's import root is
 * not always the repository root (`backend/app/core/security.py` imported as `app.core.security`).
 * Read the module file (relative imports from this file's package, absolute ones from the nearest
 * ancestor folder that has it) and take a top-level `NAME = "literal"`. Anything else stays open.
 */
function moduleConstant(source: string, file: string, value: SgNode): ReturnType<typeof literalOf> {
  let head: string;
  let attr: string;
  if (value.kind() === "attribute" && value.field("object")?.kind() === "identifier") {
    head = value.field("object")!.text();
    attr = value.field("attribute")?.text() ?? "";
  } else if (value.kind() === "identifier") {
    head = value.text();
    attr = "";
  } else return null;
  let module: string | null = null;
  for (const match of source.matchAll(/^[ \t]*from\s+(\.*[\w.]*)\s+import\s+\(?([^)\n]+)\)?/gm)) {
    for (const part of match[2]!.split(",")) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if ((alias ?? orig) !== head) continue;
      // `from pkg import mod` + `mod.NAME`, or `from pkg.mod import NAME` + `NAME`.
      module = attr ? `${match[1]}${match[1]!.endsWith(".") ? "" : "."}${orig}` : match[1]!;
      if (!attr) attr = orig!;
    }
  }
  if (!module && attr) {
    for (const match of source.matchAll(/^[ \t]*import\s+([\w.]+)(?:\s+as\s+(\w+))?\s*$/gm)) if ((match[2] ?? match[1]) === head) module = match[1]!;
  }
  if (!module || !attr) return null;
  const dots = /^\.*/.exec(module)![0].length;
  const rel = module.slice(dots).split(".").filter(Boolean).join("/");
  const dir = file.split("/").slice(0, -1);
  const bases = dots ? [dir.slice(0, dir.length - (dots - 1)).join("/")] : dir.map((_, i) => dir.slice(0, dir.length - i).join("/")).concat([""]);
  for (const base of bases) {
    for (const candidate of [`${rel}.py`, `${rel}/__init__.py`]) {
      const path = [base, candidate].filter(Boolean).join("/");
      try {
        if (!files.exists(path)) continue;
        return constantIn(files.read(path), attr);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Where a name's value is a literal the reader did not see: the definition, then one dataflow
 * crawl, then the imported module's top-level constant. A failure leaves the reader’s value.
 * Installed packages are not followed.
 */
async function enrich(calls: Map<ExtractedCall, SgNode>, scope: ReturnType<typeof extractPython>["scope"], source: string, file: string): Promise<void> {
  let definition: ReturnType<typeof symbols>["definition"] | null = null;
  let sources: ReturnType<typeof dataflow>["sources"] | null = null;
  try {
    definition = symbols("python").definition;
    sources = dataflow("python").sources;
  } catch {
    return;
  }
  const resolve = async (value: SgNode): Promise<ReturnType<typeof literalOf>> => {
    try {
      const reached = await crawl(sources!, value, { maxDepth: 8, maxSteps: 2_000 });
      for (const [reachedNode, edge] of reached) {
        if (edge && edge.kind !== "literal" && reachedNode.kind() !== "string" && reachedNode.kind() !== "integer") continue;
        const literal = literalOf(reachedNode);
        if (literal) return literal;
      }
      if (!definition) return moduleConstant(source, file, value);
      // `security.ALGORITHM`: the module attribute, not the module, holds the value.
      const name = value.kind() === "identifier" ? value
        : value.kind() === "attribute" ? value.field("attribute")
        : value.find({ rule: { kind: "identifier" } });
      const def = definition.get(name ?? value)?.[0];
      const parent = def?.node.parent();
      if (parent?.kind() === "assignment") return literalOf(parent.field("right") ?? parent);
    } catch {
      // The reader’s value stands.
    }
    return moduleConstant(source, file, value);
  };
  for (const [call, node] of calls) {
    const args = node.field("arguments")?.children().filter((child) => child.isNamed()) ?? [];
    for (const arg of call.args) {
      const isList = arg.value.kind === "list" && (arg.value.items ?? []).some((item) => item.kind === "name");
      if ((arg.value.kind !== "name" && !isList) || hasLocalRecord(arg, call, scope)) continue;
      const slot = arg.name
        ? args.find((child) => child.kind() === "keyword_argument" && child.field("name")?.text() === arg.name)
        : args.filter((child) => child.kind() !== "keyword_argument")[arg.index ?? -1];
      const value = slot?.kind() === "keyword_argument" ? slot.field("value") : slot;
      if (!value) continue;
      if (!isList) {
        const literal = await resolve(value);
        if (literal) arg.value = literal;
        continue;
      }
      // `algorithms=[security.ALGORITHM]`: resolve each named item of a literal list.
      const nodes = value.kind() === "list" ? value.children().filter((child) => child.isNamed() && child.kind() !== "comment") : [];
      const items = arg.value.items!;
      if (nodes.length !== items.length) continue;
      for (const [i, item] of items.entries()) {
        if (item.kind !== "name") continue;
        const literal = await resolve(nodes[i]!);
        if (literal) items[i] = literal;
      }
    }
  }
}

function fnName(fn: SgNode): string {
  return fn.field("name")?.text() ?? "<anonymous>";
}

const named = (node: SgNode | null | undefined) =>
  node?.children().filter((child) => child.isNamed() && child.kind() !== "comment") ?? [];

/** The Python index can omit stdlib definitions. Prove a direct, unshadowed
 * module import syntactically in that case; do not guess through rebinding.
 */
function subprocessImport(root: SgNode, node: SgNode, call: ExtractedCall, references: Map<string, SgNode[]>): boolean {
  const fn = node.field("function");
  const local = fn?.kind() === "attribute" ? fn.field("object") : fn;
  if (local?.kind() !== "identifier" || call.importLine === null) return false;
  try {
    const defs = symbols("python").definition.get(local) ?? [];
    if (defs.length && !importedFrom(node, call.importLine)) return false;
  } catch {
    // The syntactic proof below still applies.
  }
  const binding = local.text();
  const launcher = call.fullPath!.split(".")[1];
  const stmt = named(root).find((item) => item.range().start.line + 1 === call.importLine);
  if (!stmt || stmt.range().end.index >= node.range().start.index) return false;
  const direct = fn?.kind() === "identifier";
  if (direct ? stmt.kind() !== "import_from_statement" || stmt.field("module_name")?.text() !== "subprocess"
             : stmt.kind() !== "import_statement") return false;
  const exported = direct ? launcher : "subprocess";
  if (!named(stmt).some((item) => item.kind() === "aliased_import"
      ? item.field("name")?.text() === exported && item.field("alias")?.text() === binding
      : item.text() === exported && binding === exported)) return false;
  // No rebinding in the call's lexical scopes. A bare use is safe only in
  // callee position, and a module name is safe only as an attribute read.
  // This intentionally declines more complex legal uses (e.g. passing the
  // imported module by value).
  const scopes = node.ancestors().filter((part) => ["function_definition", "class_definition", "lambda"].includes(String(part.kind())));
  if (!references.has(binding)) references.set(binding, root.findAll({ rule: { kind: "identifier", regex: `^${binding}$` } }));
  return references.get(binding)!.every((ref) => {
    const parents = ref.ancestors();
    if (parents.some((part) => part.equals(stmt))) return true;
    if (parents.some((part) => part.kind() === "global_statement" || part.kind() === "nonlocal_statement")) return false;
    const parent = ref.parent();
    if (parent?.kind() === "attribute" && parent.field("object")?.equals(ref)) {
      // A write to a module member doesn't need a global declaration and can
      // escape even from another function.
      return !parents.some((part) => {
        if (part.kind() === "delete_statement" || part.kind() === "as_pattern_target") return true;
        if (!["assignment", "augmented_assignment", "named_expression", "for_statement", "for_in_clause"].includes(String(part.kind()))) return false;
        const lhs = part.field("left") ?? part.field("name");
        return lhs && lhs.range().start.index <= ref.range().start.index && ref.range().end.index <= lhs.range().end.index;
      });
    }
    let ownScope = parents.find((part) => ["function_definition", "class_definition", "lambda"].includes(String(part.kind())));
    // A def/class name binds in the enclosing scope, unlike its parameters.
    if (ownScope?.field("name")?.equals(ref)) {
      ownScope = parents.slice(parents.indexOf(ownScope) + 1)
        .find((part) => ["function_definition", "class_definition", "lambda"].includes(String(part.kind())));
    }
    if (ownScope && !scopes.some((scope) => scope.equals(ownScope!))) return true;
    if (parent?.kind() === "call" && parent.field("function")?.equals(ref)) return true;
    if (parent?.kind() === "attribute" && parent.field("attribute")?.equals(ref)) return true;
    return false;
  });
}

function subprocessUses(root: SgNode, file: string, calls: Map<ExtractedCall, SgNode>): PyUse[] {
  const uses: PyUse[] = [];
  const references = new Map<string, SgNode[]>();
  for (const [call, node] of calls) {
    if (!isPythonProcessLauncher(call.fullPath)) continue;
    const args = named(node.field("arguments"));
    // Unpacking can change args, shell or executable. A shell is not direct argv.
    if (args.some((arg) => arg.kind() === "list_splat" || arg.kind() === "dictionary_splat")) continue;
    const kwargs = new Map<string, SgNode>();
    const positional: SgNode[] = [];
    let ambiguous = false;
    for (const arg of args) {
      if (arg.kind() !== "keyword_argument") { positional.push(arg); continue; }
      const key = arg.field("name")?.text();
      const value = arg.field("value");
      if (!key || !value || kwargs.has(key)) { ambiguous = true; break; }
      kwargs.set(key, value);
    }
    // Positional options after argv could supply executable or shell.
    if (ambiguous || positional.length > 1 || (positional.length && kwargs.has("args")) ||
        (kwargs.has("shell") && kwargs.get("shell")?.kind() !== "false") ||
        (kwargs.has("executable") && kwargs.get("executable")?.kind() !== "none")) continue;
    const sequence = positional[0] ?? kwargs.get("args");
    if (sequence?.kind() !== "list" && sequence?.kind() !== "tuple") continue;
    const words = named(sequence);
    if (words.some((word) => word.kind() === "list_splat")) continue;
    const argv = words.map((word) => word.kind() === "string" ? /^(['"])([^\\'"\r\n]*)\1$/.exec(word.text())?.[2] ?? null : null);
    const classified = classifyProcessArgv(argv);
    if (!classified.length || !subprocessImport(root, node, call, references)) continue;
    for (const result of classified) {
      const known = result.family !== "unknown" && result.algorithm !== null && result.key_bits !== null;
      uses.push({
        ...result, file, line: call.line, callee: call.callee.split(".").at(-1)!, protocol: null,
        resolution: { status: "module", module: "subprocess", imported: call.fullPath!, via: "literal-argv",
          definedAt: { file, line: call.importLine! } },
        algorithmSource: { how: result.algorithm ? "argument" : "unknown" },
        proposed: known ? "confirmable" : "needs_validation",
        blockers: !known && !result.blockers.length ? ["argv does not establish the key algorithm and size"] : result.blockers,
        reach: { status: call.inFunction ? "unknown" : "top-level", from: call.inFunction ?? "<module>", functions: [], entries: [] },
      });
    }
  }
  return uses;
}

/** Callers of the function around each use, when the Python call graph answers. Otherwise unknown. */
async function attachReach(root: SgNode, scan: PyScan, writeSites: Map<PyUse, SgNode>): Promise<void> {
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
    const site = writeSites.get(use) ?? sites.find((node) => {
      const target = node.field("function");
      return (target?.field("attribute") ?? target)?.text() === use.callee;
    }) ?? sites[0];
    if (!site) continue;
    const fn = site.ancestors().find((node) => node.is("function_definition"));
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
 * Returns null when the file has no use of a modeled library. Inert calls still count as model
 * coverage, without adding a finding or an API gap.
 */
export async function scanPython(root: SgNode, source: string, libraries: readonly LibrarySecurity[]): Promise<PyScan | null> {
  const file = root.getRoot().relativeFilename();
  const extracted = extractPython(file, source);
  const nodes = callNodes(root, extracted);
  await enrich(nodes, extracted.scope, source, file);
  let writeSites = new Map<PyUse, SgNode>();
  try {
    writeSites = applyPythonResults(root, nodes, libraries);
  } catch {
    // A lookup without semantic analysis leaves lexical results in place.
  }
  const scan = classifyExtracted(extracted, libraries);
  const extra = [...vaultSshUses(file, nodes), ...subprocessUses(root, file, nodes), ...writeSites.keys()];
  scan.uses.push(...extra);
  if (extra.length) {
    scan.uses.sort((a, b) => a.line - b.line || a.api.localeCompare(b.api));
    scan.models = [...new Set([...scan.models, ...extra.map((use) => use.resolution.module!)])].sort();
  }
  // symbols/types: a class of this repository is not a finding; a modeled type the reader missed is.
  // A lookup that does not resolve leaves the reader's result.
  try {
    await applyPyReceivers(root, scan, libraries);
  } catch {
    // The reader's result stands.
  }
  await attachReach(root, scan, writeSites);
  if (!scan.models.length) return null;
  return JSON.parse(JSON.stringify(scan)) as PyScan;
}
