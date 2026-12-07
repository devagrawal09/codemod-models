import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

/** Whether `module` is Zustand: `zustand` or one of its entry points (`zustand/middleware`). */
export function isZustandModule(module: string): boolean {
  return module === "zustand" || module.startsWith("zustand/");
}

function langOf(node: SgNode): "typescript" | "tsx" | "javascript" | "jsx" {
  const name = node.getRoot().filename();
  if (/\.tsx$/.test(name)) return "tsx";
  if (/\.(mts|cts|ts)$/.test(name)) return "typescript";
  if (/\.jsx$/.test(name)) return "jsx";
  return "javascript";
}

/** `file:line:column` of `node`, for error messages. */
export function where(node: SgNode): string {
  const { start } = node.range();
  const root = node.getRoot();
  return `${root.relativeFilename?.() ?? root.filename()}:${start.line + 1}:${start.column + 1}`;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

/** Uses of the name declared at `nameNode`, by the analysis, without the declaration itself. */
export function usesOf(nameNode: SgNode): SgNode[] {
  // `get` is undefined when nothing references the name.
  const refs = symbols(langOf(nameNode)).references.get(nameNode) ?? [];
  return refs.map((edge) => edge.node).filter((n) => n.key() !== nameNode.key());
}
