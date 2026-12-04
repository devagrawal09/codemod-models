import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

// Syntax helpers the migration needs beyond what the router models expose.

type Lang = "typescript" | "tsx" | "javascript" | "jsx";

function langOf(node: SgNode): Lang {
  const name = node.getRoot().filename();
  if (/\.tsx$/.test(name)) return "tsx";
  if (/\.(mts|cts|ts)$/.test(name)) return "typescript";
  if (/\.jsx$/.test(name)) return "jsx";
  return "javascript";
}

export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename?.() ?? node.getRoot().filename();
}

export function where(node: SgNode): string {
  const { start } = node.range();
  return `${fileOf(node)}:${start.line + 1}:${start.column + 1}`;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/**
 * Where `node`'s name is declared, by the analysis: the import binding for a
 * package import, or the declaration. `undefined` when the analysis has no
 * answer (semantic analysis off).
 */
export function definitionOf(node: SgNode): SgNode | null | undefined {
  let lookup;
  try {
    lookup = symbols(langOf(node)).definition;
  } catch {
    return undefined;
  }
  const edges = lookup.get(node);
  if (edges === undefined) return undefined;
  return edges[0]?.node ?? null;
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

/** The JSX tag name node of an element (opening tag's name for a full element). */
export function tagNameOf(element: SgNode): SgNode | null {
  if (element.is("jsx_self_closing_element")) return element.field("name");
  if (element.is("jsx_element")) return element.field("open_tag")?.field("name") ?? null;
  return null;
}

/** An element's attributes by name (`use:tooltip` keeps its namespace), each the attribute node. */
export function attributesOf(element: SgNode): Map<string, SgNode> {
  const tag = element.is("jsx_element") ? element.field("open_tag") : element;
  const out = new Map<string, SgNode>();
  for (const attr of tag?.children() ?? []) {
    if (!attr.is("jsx_attribute")) continue;
    const name = attr.child(0);
    if (name) out.set(name.text(), attr);
  }
  return out;
}

/** An attribute's value: the expression inside `{}`, the string, or null for a bare attribute. */
export function attributeValue(attr: SgNode): SgNode | null {
  const value = attr.children().slice(1).find((n) => n.isNamed());
  if (!value) return null;
  if (value.is("jsx_expression")) return value.children().find((n) => n.isNamed() && !n.is("comment")) ?? null;
  return value;
}

/** Uses of the name declared at `nameNode`, by the analysis, without the declaration itself. */
export function usesOf(nameNode: SgNode): SgNode[] {
  // `get` is undefined when nothing references the name.
  const refs = symbols(langOf(nameNode)).references.get(nameNode) ?? [];
  return refs.map((edge) => edge.node).filter((n) => n.key() !== nameNode.key());
}
