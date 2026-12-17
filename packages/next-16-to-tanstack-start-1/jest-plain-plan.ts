import type { SgNode } from "codemod/ast-grep";

/** Keep the user's config and wrap only a recognizable CommonJS-transform project. */
export function plainJestPlan(root: SgNode, helper: string): { text: string; customResolver: boolean } | null {
  const source = root.getRoot().source();
  const top = root.children();
  const esm = top.find(node => node.kind() === "export_statement" && /^export\s+default\b/.test(node.text()));
  const assignments = top.filter(node => node.kind() === "expression_statement")
    .flatMap(node => node.children().filter(child => child.kind() === "assignment_expression" && child.field("left")?.text() === "module.exports"));
  if (assignments.length > 1 || (esm && assignments.length)) return null;
  const exported = esm?.field("value") ?? assignments[0]?.field("right");
  if (!exported) return null;
  const unwrap = (node: SgNode | undefined | null): SgNode | null => {
    if (node?.kind() === "parenthesized_expression" || node?.kind() === "satisfies_expression" || node?.kind() === "as_expression")
      return unwrap(node.children().find(child => child.isNamed()));
    return node ?? null;
  };
  let object = unwrap(exported);
  if (object?.kind() === "identifier") {
    const name = object.text();
    const declarations = top.flatMap(node => node.kind() === "lexical_declaration" ? node.children() : []);
    const declaration = declarations.find(node => node.kind() === "variable_declarator" && node.field("name")?.text() === name);
    object = unwrap(declaration?.field("value"));
  }
  if (object?.kind() !== "object" || object.children().some(node => node.kind() === "spread_element")) return null;
  const field = (name: string) => object.children().find(node =>
    (node.field("key")?.text() ?? (node.kind() === "shorthand_property_identifier" ? node.text() : "")).replace(/^["']|["']$/g, "") === name);
  const transform = field("transform")?.field("value");
  const dir = field("rootDir");
  if (transform?.kind() !== "object" || field("projects") || field("extensionsToTreatAsEsm") ||
      /\buseESM\s*:\s*true\b/.test(transform.text()) || (dir && !/^["']\.\/?["']$/.test(dir.field("value")?.text() ?? ""))) return null;

  let binding = "withStartJest";
  while (new RegExp(`\\b${binding}\\b`).test(source)) binding += "_";
  const start = exported.range().start.index;
  const end = exported.range().end.index;
  // ast-grep indexes UTF-8 bytes, not JavaScript string positions.
  const byteToString = (bytes: number) => {
    let count = 0;
    let index = 0;
    for (const char of source) {
      if (count >= bytes) break;
      const code = char.codePointAt(0)!;
      count += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      index += char.length;
    }
    return index;
  };
  const expressionStart = byteToString(start);
  const expressionEnd = byteToString(end);
  const expression = source.slice(expressionStart, expressionEnd);
  const before = source.slice(0, expressionStart);
  const after = source.slice(expressionEnd);
  // In CJS, do not move any `"use strict"` directive or change when the
  // app's own config initializers run. Require the helper at the export.
  if (!esm) return { text: `${before}require(${JSON.stringify(helper)})(${expression})${after}`, customResolver: Boolean(field("resolver")) };
  const first = top.find(node => node.kind() !== "hash_bang_line" && node.kind() !== "comment");
  const insert = first ? byteToString(first.range().start.index) : 0;
  const text = `${before.slice(0, insert)}import ${binding} from ${JSON.stringify(helper)};\n${before.slice(insert)}${binding}(${expression})${after}`;
  return { text, customResolver: Boolean(field("resolver")) };
}
