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

/**
 * An absent rule whose arguments are not also `from` arguments does not choose the algorithm.
 * It fills a missing size or curve once a `from` rule has named the same family
 * (`createKey("RSA")` with no size is 2048; `createKey()` is not RSA). An empty list is the
 * algorithm default, not a size fill.
 */
export function absentFillsSize(absent: unknown[], fromArgs: unknown[]): boolean {
  if (!absent.length) return false;
  const from = new Set(fromArgs.map((arg) => JSON.stringify(arg)));
  return !absent.some((arg) => from.has(JSON.stringify(arg)));
}

/** A size or curve an absent rule can fill in, and whether any of its arguments was passed. */
export interface SizeFill {
  family: string;
  key_bits: number | null;
  parameters?: string;
  note?: string;
  passed: boolean;
}

/**
 * After the family is known, the first size-fill rule of that family whose arguments were not
 * passed supplies a missing size or curve. It does not replace a size or curve already set, and
 * it does not apply when the family is still unknown.
 */
export function sizeDefault(
  decided: { family: string; key_bits: number | null; parameters: string | null },
  rules: SizeFill[],
): { key_bits: number | null; parameters: string | null; note: string } | null {
  if (!decided.family || decided.family === "unknown" || decided.family === "symmetric") return null;
  for (const rule of rules) {
    if (rule.passed || rule.family !== decided.family) continue;
    const key_bits = decided.key_bits === null && typeof rule.key_bits === "number" ? rule.key_bits : null;
    const parameters = decided.parameters ? null : rule.parameters ?? null;
    if (key_bits === null && !parameters) continue;
    return { key_bits, parameters, note: rule.note ?? "none of the listed arguments is passed" };
  }
  return null;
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
