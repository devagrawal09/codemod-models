/**
 * pieces-inside-steps: in a migration's `workflow.ts`, calls to
 * `@codemod-models/*` functions run inside a step: in a callback given to
 * `step(…)`, `forEachFile(…)` or `dependencyGraph(…)`, or in a local function
 * whose every caller (by `callGraph`) is inside one. A call that is itself
 * the task given to `step` (`step("x", piece())`) builds the task and counts
 * as inside. Type-only uses are not calls, so they never count.
 */
import type { SgNode } from "codemod/ast-grep";
import { callGraph, symbols } from "codemod/semantic";
import { type Packages, packageOf } from "./packages.ts";
import { calleeOf, declaredInPackage, type Finding, type ImportBinding, lang, lineOf, sameModule } from "./common.ts";

const FUNCTIONS = ["arrow_function", "function_expression", "function_declaration", "method_definition", "generator_function_declaration"];

/** Whether a call is a task-taking call: `step`, `forEachFile` from codemod/workflow, `dependencyGraph` from codemod/deps. */
function isTaskCall(call: SgNode, local: Map<string, ImportBinding>): boolean {
  const callee = calleeOf(call, local);
  if (!callee || callee.member !== null) return false;
  return (sameModule(callee.module, "codemod/workflow") && (callee.name === "step" || callee.name === "forEachFile")) ||
    (sameModule(callee.module, "codemod/deps") && callee.name === "dependencyGraph");
}

/** Where a node runs. */
type Place = { at: "step" } | { at: "top" } | { at: "function"; fn: SgNode } | { at: "unknown"; line: number };

/**
 * Where a node runs: "step" inside a step's callback, the enclosing named
 * function, "top" for the body of main or the module, or "unknown" when a
 * tree-sitter parse error sits around it (the enclosing function is lost).
 */
function placeOf(node: SgNode, local: Map<string, ImportBinding>, main: SgNode | null): Place {
  for (const a of node.ancestors()) {
    if (a.kind() === "ERROR") return { at: "unknown", line: a.range().start.line + 1 };
    if (!FUNCTIONS.includes(String(a.kind()))) {
      if (a.kind() === "call_expression" && isTaskCall(a, local) && a.field("arguments")?.contains(node)) return { at: "step" };
      continue;
    }
    if (main && a.equals(main)) return { at: "top" };
    const holder = a.parent()?.kind() === "arguments" ? a.parent()!.parent() : null;
    if (holder?.kind() === "call_expression" && isTaskCall(holder, local)) return { at: "step" };
    if (a.kind() === "function_declaration" || a.parent()?.kind() === "variable_declarator") return { at: "function", fn: a };
  }
  return { at: "top" };
}

/**
 * Findings for one migration `workflow.ts`, and a preview: the same check on
 * calls to relative imports (helpers that will move into models), as notes.
 */
export function piecesInsideSteps(path: string, root: SgNode, local: Map<string, ImportBinding>, targetRoot: string, packages: Packages): { findings: Finding[]; preview: string[] } {
  const ownPackage = packageOf(path, packages)?.dir ?? null;
  const findings: Finding[] = [];
  const preview: string[] = [];
  const main =
    root.find({ rule: { kind: "function_declaration", inside: { kind: "export_statement", regex: "^export default" } } }) ??
    root.find({ rule: { kind: "arrow_function", inside: { kind: "export_statement", regex: "^export default" } } });
  const { callers } = callGraph(lang());

  /**
   * Where a local function is called: `callGraph` callers, else the calls
   * among `symbols().references` of its name (`callGraph` gives no callers
   * for `const f = () => …`).
   */
  const callSites = (fn: SgNode): SgNode[] => {
    const edges = callers.get(fn) ?? [];
    if (edges.length) return edges.map((e) => e.site);
    const name = fn.kind() === "function_declaration" ? fn.field("name") : fn.parent()?.kind() === "variable_declarator" ? fn.parent()!.field("name") : null;
    if (!name) return [];
    return (symbols(lang()).references.get(name) ?? [])
      .map((ref) => ref.node.parent())
      .filter((p): p is SgNode => p?.kind() === "call_expression" && Boolean(p.field("function")?.text() === name.text()));
  };

  /** The name of a local function, for messages. */
  const nameOf = (fn: SgNode): string =>
    (fn.kind() === "function_declaration" ? fn.field("name")?.text() : fn.parent()?.kind() === "variable_declarator" ? fn.parent()!.field("name")?.text() : null) ?? "a function";

  /**
   * Why a local function may run outside a step, or null when every call of
   * it runs inside one (following callers of callers). A function with no
   * call site found, or only passed by reference, counts as outside.
   */
  const whyOutside = (fn: SgNode, seen: Set<string>): string | { unknown: string } | null => {
    if (seen.has(fn.key())) return null;
    seen.add(fn.key());
    const sites = callSites(fn);
    if (sites.length === 0) return `no call of ${nameOf(fn)}() was found`;
    for (const site of sites) {
      const place = placeOf(site, local, main);
      if (place.at === "step") continue;
      if (place.at === "unknown") return { unknown: `${nameOf(fn)}() is called on line ${lineOf(site)}, inside a parse error` };
      if (place.at === "top") return `${nameOf(fn)}() is called in the workflow body on line ${lineOf(site)}`;
      const why = whyOutside(place.fn, seen);
      if (why) return why;
    }
    return null;
  };

  for (const call of root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
    const callee = call.kind() === "call_expression" ? calleeOf(call, local) : null;
    const declaredIn = declaredInPackage(callee, targetRoot, packages);
    const model = Boolean(callee?.module?.startsWith("@codemod-models/")) || (declaredIn !== null && declaredIn !== ownPackage);
    const elsewhere = callee?.resolved?.kind === "declaration" && callee.resolved.file !== targetRoot + path;
    const relative = Boolean(callee?.module?.startsWith(".")) || (declaredIn === ownPackage && elsewhere);
    if (!callee || (!model && !relative)) continue;
    const place = placeOf(call, local, main);
    if (place.at === "step") continue;
    const why = place.at === "function" ? whyOutside(place.fn, new Set()) : null;
    if (place.at === "function" && !why) continue;
    if (place.at === "unknown" || (why && typeof why !== "string")) {
      const reason = place.at === "unknown" ? `it sits inside a parse error (line ${place.line})` : (why as { unknown: string }).unknown;
      preview.push(`pieces-inside-steps: can't tell where ${call.field("function")?.text() ?? "a call"}() on ${path}:${lineOf(call)} runs: ${reason}`);
      continue;
    }
    const where = place.at === "top" ? "the workflow body" : `a function called outside a step (${why})`;
    if (relative) {
      preview.push(`pieces-inside-steps (preview, own helper): ${path}:${lineOf(call)} ${call.field("function")!.text()}() from ${callee.module ?? "this package"} runs in ${where}`);
      continue;
    }
    findings.push({
      file: path,
      line: lineOf(call),
      rule: "pieces-inside-steps",
      message: `${call.field("function")!.text()}() from ${callee.module ?? declaredIn} runs in ${where}: call it inside step(…) or forEachFile(…)`,
    });
  }
  return { findings, preview };
}
