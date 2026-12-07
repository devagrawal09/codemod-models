import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { apiOf, languageOf, namedChildren, strip } from "./bindings.ts";

const MAX_HOPS = 25;

/** What a value statically is, or why it isn't known. */
export type Known = { known: true; value: unknown } | { known: false; node: SgNode };

/**
 * The expression a name stands for: an identifier bound to a `const` (in this
 * file or, through imports, another workspace file) is replaced by its
 * initializer, repeatedly. nuqs's own exports, `let`/`var`, parameters and
 * anything else are returned as they are.
 */
export function resolve(expr: SgNode | null | undefined): SgNode | null {
  let node = strip(expr);
  for (let hops = 0; node && hops < MAX_HOPS; hops++) {
    if (!node.is("identifier") || apiOf(node)) return node;
    const value = constValueOf(node);
    if (!value) return node;
    node = strip(value);
  }
  return node;
}

/** The initializer of the `const` an identifier names, or null. */
export function constValueOf(name: SgNode): SgNode | null {
  const definition = symbols(languageOf(name)).definition.get(name)?.[0];
  if (!definition) return null;
  const node = definition.node;
  const declarator = node.is("variable_declarator")
    ? node
    : node.ancestors().find((a) => a.is("variable_declarator"));
  if (!declarator || !declarator.field("name")?.is("identifier")) return null;
  const declaration = declarator.parent();
  if (!declaration?.is("lexical_declaration") || declaration.child(0)?.text() !== "const") return null;
  return declarator.field("value");
}

/**
 * The value of an expression made of literals: strings, numbers, booleans,
 * null and undefined, arrays and objects of them, `as const`, and `const`
 * names or members of `const` objects that hold them (across files). Unknown
 * for anything computed.
 */
export function staticValue(expr: SgNode | null | undefined, hops = 0): Known {
  const node = resolve(expr);
  if (!node) return { known: true, value: undefined };
  if (hops > MAX_HOPS) return { known: false, node };
  if (node.is("string")) return { known: true, value: stringValue(node) };
  if (node.is("template_string")) {
    if (namedChildren(node).some((c) => c.is("template_substitution"))) return { known: false, node };
    return { known: true, value: stringValue(node) };
  }
  if (node.is("number")) return { known: true, value: Number(node.text().replace(/_/g, "")) };
  if (node.is("true")) return { known: true, value: true };
  if (node.is("false")) return { known: true, value: false };
  if (node.is("null")) return { known: true, value: null };
  if (node.is("undefined") || (node.is("identifier") && node.text() === "undefined")) {
    return { known: true, value: undefined };
  }
  if (node.is("unary_expression")) {
    const operator = node.field("operator")?.text();
    const operand = staticValue(node.field("argument"), hops + 1);
    if (!operand.known || typeof operand.value !== "number") return { known: false, node };
    if (operator === "-") return { known: true, value: -operand.value };
    if (operator === "+") return { known: true, value: operand.value };
    return { known: false, node };
  }
  if (node.is("array")) {
    const items: unknown[] = [];
    for (const item of namedChildren(node)) {
      if (item.is("spread_element")) {
        const spread = staticValue(namedChildren(item)[0], hops + 1);
        if (!spread.known || !Array.isArray(spread.value)) return { known: false, node };
        items.push(...spread.value);
        continue;
      }
      const value = staticValue(item, hops + 1);
      if (!value.known) return value;
      items.push(value.value);
    }
    return { known: true, value: items };
  }
  if (node.is("object")) {
    const out: Record<string, unknown> = {};
    for (const entry of namedChildren(node)) {
      if (entry.is("pair")) {
        const key = propertyKey(entry.field("key"));
        const value = staticValue(entry.field("value"), hops + 1);
        if (key === null || !value.known) return { known: false, node };
        out[key] = value.value;
      } else if (entry.is("shorthand_property_identifier")) {
        const value = staticValue(entry, hops + 1);
        if (!value.known) return { known: false, node };
        out[entry.text()] = value.value;
      } else if (entry.is("spread_element")) {
        const spread = staticValue(namedChildren(entry)[0], hops + 1);
        if (!spread.known || typeof spread.value !== "object" || spread.value === null) return { known: false, node };
        Object.assign(out, spread.value);
      } else {
        return { known: false, node };
      }
    }
    return { known: true, value: out };
  }
  if (node.is("member_expression") || node.is("subscript_expression")) {
    const object = staticValue(node.field("object"), hops + 1);
    const key = node.is("member_expression")
      ? node.field("property")?.text() ?? null
      : staticValue(node.field("index"), hops + 1);
    const name = typeof key === "string" || key === null ? key : key.known ? String(key.value) : null;
    if (!object.known || name === null || typeof object.value !== "object" || object.value === null) {
      return { known: false, node };
    }
    if (!(name in object.value)) return { known: false, node };
    return { known: true, value: (object.value as Record<string, unknown>)[name] };
  }
  return { known: false, node };
}

/** An object key as text: `a`, `"a"`, `1`, `["a"]`; null when computed from something unknown. */
export function propertyKey(key: SgNode | null | undefined): string | null {
  if (!key) return null;
  if (key.is("property_identifier") || key.is("identifier")) return key.text();
  if (key.is("string")) return stringValue(key);
  if (key.is("number")) return String(Number(key.text()));
  if (key.is("computed_property_name")) {
    const value = staticValue(namedChildren(key)[0]);
    return value.known && (typeof value.value === "string" || typeof value.value === "number")
      ? String(value.value)
      : null;
  }
  return null;
}

function stringValue(node: SgNode): string {
  let out = "";
  for (const part of namedChildren(node)) {
    if (part.is("string_fragment")) out += part.text();
    else if (part.is("escape_sequence")) out += unescape(part.text());
  }
  return out;
}

function unescape(sequence: string): string {
  try {
    return JSON.parse(`"${sequence.replace(/^\\'/, "'")}"`);
  } catch {
    return sequence.slice(1);
  }
}
