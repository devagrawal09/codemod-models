/** A node the allow-list reader needs. A real `SgNode` satisfies this; tests pass a fake. */
export interface Lit {
  kind(): string;
  text(): string;
  field(name: string): Lit | null;
  children(): { isNamed(): boolean; kind(): string; text(): string }[];
}

/**
 * Strings a literal, a number (with its sign) or an enum member could be in a model's name table.
 * The table decides which, if any, is an algorithm: `-7`, `COSEALG.ES256` and `"ES256"` are all tried,
 * and nothing here names an algorithm.
 */
export function literalKeys(node: Lit | null | undefined): string[] {
  if (!node) return [];
  const kind = String(node.kind());
  if (kind === "string" || kind === "string_literal") return [node.text().slice(1, -1)];
  if (kind === "template_string" && !node.text().includes("${")) return [node.text().slice(1, -1)];
  if (kind === "number") {
    const text = node.text().replace(/_/g, "");
    return /^-?\d+$/.test(text) ? [String(Number(text))] : [];
  }
  if (kind === "unary_expression") {
    const operator = node.field("operator")?.text() ?? node.children().find((child) => !child.isNamed())?.text() ?? "";
    const argument = node.field("argument") ?? node.children().find((child) => child.isNamed()) ?? null;
    if ((operator === "-" || operator === "+") && argument && String(argument.kind()) === "number") {
      const text = argument.text().replace(/_/g, "");
      if (/^\d+$/.test(text)) return [operator === "-" ? `-${Number(text)}` : String(Number(text))];
    }
    return [];
  }
  if (kind === "member_expression") {
    const property = node.field("property")?.text() ?? "";
    if (!/^[A-Za-z_]\w*$/.test(property)) return [];
    const objectText = node.field("object")?.text() ?? "";
    const keys = /^[A-Za-z_]\w*$/.test(objectText) ? [`${objectText}.${property}`] : [];
    keys.push(property);
    return keys;
  }
  return [];
}
