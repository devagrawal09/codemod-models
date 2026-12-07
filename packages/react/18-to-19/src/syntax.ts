import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";
import { freshName } from "codemod/ast-edit";

/** `src/card.tsx:12`, for error messages. */
export function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

export function args(call: SgNode): SgNode[] {
  return namedChildren(call.field("arguments"));
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/** Whether `name` is free in `node`'s file. */
export function isFree(node: SgNode, name: string): boolean {
  return freshName(node, name) === name;
}

function languageOf(node: SgNode): AnalysisLanguage {
  const file = node.getRoot().filename();
  if (/\.tsx$/.test(file)) return "tsx";
  if (/\.[mc]?ts$/.test(file)) return "typescript";
  if (/\.jsx$/.test(file)) return "jsx";
  return "javascript";
}

/** Uses of a local binding inside `scope`, the binding itself left out. */
export function localUses(binding: SgNode, scope: SgNode): SgNode[] {
  const references = symbols(languageOf(binding)).references.get(binding) ?? [];
  return references.map((edge) => edge.node).filter((node) => !node.equals(binding) && scope.contains(node));
}

/** `Name.<property> = …` statements in `node`'s file. */
export function staticAssignments(node: SgNode, name: string | null, property: string): SgNode[] {
  if (!name) return [];
  return node
    .getRoot()
    .root()
    .findAll({ rule: { kind: "expression_statement" } })
    .filter((statement) => {
      const assignment = namedChildren(statement)[0];
      const left = assignment?.is("assignment_expression") ? assignment.field("left") : null;
      return left?.is("member_expression") && left.field("object")?.text() === name && left.field("property")?.text() === property;
    });
}
