// Literal values, through module-level constants and imports.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { namedChildren, strip, stringValue } from "./syntax.ts";

/**
 * The value of a literal expression: strings, numbers, `True`/`False`,
 * `None` (as null), lists, tuples, sets (as arrays) and dicts with literal
 * keys, also behind a module-level constant or an import of one.
 * `undefined` when it isn't known statically.
 */
export function staticValue(node: SgNode | null | undefined, depth = 0): unknown {
  const value = strip(node);
  if (!value || depth > 6) return undefined;
  if (value.is("string") || value.is("concatenated_string")) return stringValue(value) ?? undefined;
  if (value.is("integer")) {
    const n = Number(value.text().replace(/_/g, ""));
    return Number.isNaN(n) ? undefined : n;
  }
  if (value.is("float")) {
    const n = Number(value.text().replace(/_/g, ""));
    return Number.isNaN(n) ? undefined : n;
  }
  if (value.is("true")) return true;
  if (value.is("false")) return false;
  if (value.is("none")) return null;
  if (value.is("unary_operator")) {
    const inner = staticValue(value.field("argument"), depth + 1);
    const op = value.children()[0]?.text();
    return typeof inner === "number" ? (op === "-" ? -inner : inner) : undefined;
  }
  if (value.is("list") || value.is("tuple") || value.is("set")) {
    const items = namedChildren(value).map((item) => staticValue(item, depth + 1));
    return items.some((i) => i === undefined) ? undefined : items;
  }
  if (value.is("dictionary")) {
    const out: Record<string, unknown> = {};
    for (const pair of namedChildren(value)) {
      if (!pair.is("pair")) return undefined;
      const key = staticValue(pair.field("key"), depth + 1);
      const item = staticValue(pair.field("value"), depth + 1);
      if ((typeof key !== "string" && typeof key !== "number") || item === undefined) return undefined;
      out[String(key)] = item;
    }
    return out;
  }
  if (value.is("identifier")) {
    const definition = symbols("python").definition.get(value)?.[0]?.node;
    const assignment = definition?.parent();
    if (assignment?.is("assignment") && assignment.field("left")?.range().start.index === definition?.range().start.index) {
      const statement = assignment.parent();
      if (statement?.parent()?.is("module")) return staticValue(assignment.field("right"), depth + 1);
    }
  }
  return undefined;
}
