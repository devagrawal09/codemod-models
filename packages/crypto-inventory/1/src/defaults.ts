/**
 * Library-default decisions the classifier applies, written so a test can run them without the
 * engine. An explicit option wins over a `fixed` rule. An `absent` rule applies only when none of
 * its arguments was passed. A number (`-7`) or an enum member (`COSEALG.ES256`) is a vocabulary key.
 */

/** A `fixed` rule does not apply when an option rule's argument was passed, even if that value is not a literal. */
export function fixedApplies(optionPassed: boolean): boolean {
  return !optionPassed;
}

/** An `absent` rule applies only when none of its arguments was passed. */
export function absentApplies(anyPassed: boolean): boolean {
  return !anyPassed;
}

/** A node reduced to the fields a vocabulary key is read from. No syntax tree. */
export interface LiteralShape {
  kind: string;
  text?: string;
  operator?: string;
  property?: string;
  argument?: LiteralShape | null;
  index?: LiteralShape | null;
}

/**
 * The vocabulary key of one allow-list item: a string, a number (including a unary `-7`), or the
 * member name of `COSEALG.ES256`. Null when it is not a literal of those shapes.
 */
export function literalKey(node: LiteralShape | null | undefined): string | null {
  if (!node) return null;
  if (node.kind === "string" || node.kind === "template_string") return node.text ?? null;
  if (node.kind === "number") return (node.text ?? "").replace(/_/g, "") || null;
  if (node.kind === "unary_expression" && node.argument?.kind === "number") {
    const digits = (node.argument.text ?? "").replace(/_/g, "");
    if (!digits) return null;
    if (node.operator === "-") return `-${digits}`;
    if (node.operator === "+") return digits;
  }
  if (node.kind === "member_expression" && node.property && /^[A-Za-z_$][\w$]*$/.test(node.property)) return node.property;
  if (node.kind === "subscript_expression") return literalKey(node.index);
  return null;
}
