/**
 * pieces-inside-steps: in a migration's `workflow.ts`, calls to
 * `@codemod-models/*` functions run inside a step: in a callback given to
 * `step(…)`, `forEachFile(…)` or `dependencyGraph(…)`, or in a local function
 * whose every caller (by `callGraph`) is inside one. A call that is itself
 * the task given to `step` (`step("x", piece())`) builds the task and counts
 * as inside. Type-only uses are not calls, so they never count.
 */
import type { SgNode } from "codemod/ast-grep";
import { callGraph } from "codemod/semantic";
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

/** Where a node runs: "step" inside a step's callback, the enclosing named function, or "top" for the body of main / the module. */
function placeOf(node: SgNode, local: Map<string, ImportBinding>, main: SgNode | null): { at: "step" } | { at: "top" } | { at: "function"; fn: SgNode } {
  for (const a of node.ancestors()) {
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

  /** Whether every caller of a local function runs inside a step, following callers of callers. */
  const callersInSteps = (fn: SgNode, seen: Set<string>): boolean => {
    if (seen.has(fn.key())) return true;
    seen.add(fn.key());
    const edges = callers.get(fn) ?? [];
    if (edges.length === 0) return false;
    return edges.every((edge) => {
      const place = placeOf(edge.site, local, main);
      if (place.at === "step") return true;
      if (place.at === "top") return false;
      return callersInSteps(place.fn, seen);
    });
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
    if (place.at === "function" && callersInSteps(place.fn, new Set())) continue;
    const where = place.at === "top" ? "the workflow body" : "a function called outside a step";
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
