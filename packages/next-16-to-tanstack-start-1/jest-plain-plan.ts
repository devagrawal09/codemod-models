import type { SgNode } from "codemod/ast-grep";

const properties = (node: SgNode | null | undefined, transformPatterns = false) => {
  if (node?.kind() !== "object") return null;
  const entries = new Map<string, SgNode>();
  for (const child of node.children().filter(child => child.isNamed() && child.kind() !== "comment")) {
    const key = child.field("key");
    const value = child.field("value");
    if (child.kind() !== "pair" || !key || !value || !["property_identifier", "string"].includes(key.kind())) return null;
    const name = key.text().replace(/^["']|["']$/g, "");
    if (entries.has(name) || (!transformPatterns && name.includes("\\"))) return null;
    entries.set(name, value);
  }
  return entries;
};
const isString = (node: SgNode | null | undefined, value: string) =>
  node?.kind() === "string" && (node.text() === `"${value}"` || node.text() === `'${value}'`);

/** Keep the user's config and wrap only a conventional, single-project CJS ts-jest config. */
export function plainJestPlan(root: SgNode, helper: string): { text: string } | null {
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
  let configDeclaration: SgNode | undefined;
  if (object?.kind() === "identifier") {
    const name = object.text();
    configDeclaration = top.find(node => node.kind() === "lexical_declaration" && node.text().startsWith("const ") &&
      node.children().some(child => child.kind() === "variable_declarator" && child.field("name")?.text() === name));
    const declarations = configDeclaration?.children().filter(node => node.kind() === "variable_declarator");
    if (declarations?.length !== 1) return null;
    object = unwrap(declarations[0]?.field("value"));
  }
  const exportStatement = esm ?? assignments[0]?.parent();
  if (top.some(node => node.isNamed() && node.id() !== exportStatement?.id() && node.id() !== configDeclaration?.id() &&
    !["comment", "hash_bang_line", "import_statement", "interface_declaration", "type_alias_declaration"].includes(node.kind()) &&
    !/^["']use strict["'];?$/.test(node.text()))) return null;
  const fields = properties(object);
  if (!fields || ["projects", "extensionsToTreatAsEsm", "globals", "resolver", "runner", "testRunner", "moduleLoader"]
    .some(name => fields.has(name))) return null;
  const dir = fields.get("rootDir");
  const preset = fields.get("preset");
  if ((dir && !isString(dir, ".") && !isString(dir, "./")) || (preset && !isString(preset, "ts-jest"))) return null;
  const transforms = properties(fields.get("transform"), true);
  if (transforms?.size !== 1) return null;
  const [[pattern, transform]] = [...transforms] as [[string, SgNode]];
  // Only the verified TS/TSX and JS/TS patterns; don't repurpose other transforms.
  if (!["^.+\\\\.tsx?$", "^.+\\\\.[jt]sx?$"].includes(pattern)) return null;
  if (!isString(transform, "ts-jest")) {
    if (transform.kind() !== "array") return null;
    const args = transform.children().filter(child => child.isNamed() && child.kind() !== "comment");
    const options = properties(args[1]);
    if (args.length !== 2 || !isString(args[0], "ts-jest") || !options || [...options].some(([name, value]) =>
      name === "useESM" ? value.text() !== "false" : name !== "tsconfig" || value.kind() !== "string")) return null;
  }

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
  if (!esm) return { text: `${before}require(${JSON.stringify(helper)})(${expression})${after}` };
  const first = top.find(node => node.kind() !== "hash_bang_line" && node.kind() !== "comment");
  const insert = first ? byteToString(first.range().start.index) : 0;
  const text = `${before.slice(0, insert)}import ${binding} from ${JSON.stringify(helper)};\n${before.slice(insert)}${binding}(${expression})${after}`;
  return { text };
}
