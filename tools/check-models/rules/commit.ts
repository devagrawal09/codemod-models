/**
 * pieces-never-commit: model pieces return changes; workflows commit. In
 * model package source, flag calls that resolve (through
 * `symbols().definition`, so aliases and re-exports count) to
 * `commitChanges`, the staging `createFile` of `codemod/workflow`,
 * `files.create`, and `write` on a workflow file or an `SgRoot`.
 */
import type { SgNode } from "codemod/ast-grep";
import { calleeOf, type Finding, type ImportBinding, lineOf, resolveName, sameModule } from "./common.ts";

/** Types whose `write` commits a file. */
const WRITABLE = /\b(WorkflowFile|SgRoot|ParseSource|FileCallback)\b/;

/** Whether `base` (the object of `base.write(…)`) is a workflow file or a parsed root. */
function isWritable(base: SgNode, local: Map<string, ImportBinding>): string | null {
  const resolved = resolveName(base, local);
  if (resolved?.kind !== "declaration") return null;
  const decl = resolved.node;
  const declText = decl.text();
  if (["required_parameter", "optional_parameter"].includes(String(decl.kind())) && WRITABLE.test(declText)) return "a parameter typed as a workflow file or root";
  const param = decl.ancestors().find((a) => a.kind() === "required_parameter" || a.kind() === "optional_parameter");
  if (param && WRITABLE.test(param.text())) return "a parameter typed as a workflow file or root";
  const declarator = decl.kind() === "variable_declarator" ? decl : decl.ancestors().find((a) => a.kind() === "variable_declarator");
  const value = declarator?.field("value");
  if (value && /^(parse|parseAsync)\(|\.getRoot\(\)$/.test(value.text().replace(/^await\s+/, ""))) return "a root from parse()";
  const fn = (param ?? decl).ancestors().find((a) => a.kind() === "arrow_function" || a.kind() === "function_expression");
  const host = fn?.parent()?.parent();
  if (host?.kind() === "call_expression" && /^forEachFile\b/.test(host.text())) return "a forEachFile callback's file";
  return null;
}

/** Findings for one model source file. */
export function piecesNeverCommit(path: string, root: SgNode, local: Map<string, ImportBinding>): Finding[] {
  const findings: Finding[] = [];
  const flag = (node: SgNode, message: string) => findings.push({ file: path, line: lineOf(node), rule: "pieces-never-commit", message });
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = calleeOf(call, local);
    if (!callee) continue;
    const via = callee.resolved?.by === "syntax" ? " (resolved by the file's imports)" : "";
    const alias = callee.base.text() !== callee.name && callee.member === null && callee.name ? ` (as ${callee.base.text()})` : "";
    if (sameModule(callee.module, "codemod/workflow") && callee.name === "commitChanges" && callee.member === null) {
      flag(call, `calls commitChanges${alias}${via}: return the changes and let the workflow commit`);
    } else if (sameModule(callee.module, "codemod/workflow") && callee.name === "createFile" && callee.member === null) {
      flag(call, `calls the staging createFile${alias}${via}: return createFile() from codemod/files instead`);
    } else if (sameModule(callee.module, "codemod/files") && callee.name === "files" && callee.member === "create") {
      flag(call, `calls files.create${via}: return createFile() from codemod/files instead`);
    } else if (callee.member === "write" && callee.module === null) {
      const what = isWritable(callee.base, local);
      if (what) flag(call, `calls ${callee.base.text()}.write on ${what}: return the edits instead`);
    }
  }
  return findings;
}
