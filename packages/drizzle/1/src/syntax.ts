import type { SgNode } from "codemod/ast-grep";
import { unquote } from "./bindings.ts";

/** Strip `x as T`, `x satisfies T`, `x!` and parentheses. */
export function unwrap(node: SgNode): SgNode {
  let n = node;
  while (n.is("as_expression") || n.is("satisfies_expression") || n.is("parenthesized_expression") || n.is("non_null_expression")) {
    const inner = n.child(n.is("parenthesized_expression") ? 1 : 0);
    if (!inner) break;
    n = inner;
  }
  return n;
}

/** A string literal's value (or a template without substitutions), else null. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.is("string")) return unquote(node.text());
  if (node.is("template_string") && !node.find({ rule: { kind: "template_substitution" } })) return unquote(node.text());
  return null;
}

/** What a function returns: its expression body, or its body's first `return`. */
export function returned(fn: SgNode): SgNode | null {
  const body = fn.field("body");
  if (!body) return null;
  if (!body.is("statement_block")) return unwrap(body);
  const ret = body.children().find((s) => s.is("return_statement"));
  const value = ret?.child(1);
  return value ? unwrap(value) : null;
}

export function isFunction(node: SgNode | null | undefined): node is SgNode {
  return !!node && (node.is("arrow_function") || node.is("function_expression"));
}

/** The `key: value` pair (or shorthand) for `key` in an object literal, or null. */
export function propertyNode(object: SgNode | null | undefined, key: string): SgNode | null {
  if (!object?.is("object")) return null;
  for (const child of object.children()) {
    if (child.is("pair") && unquote(child.field("key")?.text() ?? "") === key) return child;
    if (child.is("shorthand_property_identifier") && child.text() === key) return child;
  }
  return null;
}

/** The value of `key` in an object literal: the pair's value, or the shorthand identifier itself. */
export function propertyValue(object: SgNode | null | undefined, key: string): SgNode | null {
  const p = propertyNode(object, key);
  if (!p) return null;
  return p.is("pair") ? p.field("value") : p;
}

/** The const a call is assigned to (through `as`, `satisfies`, `await`), and whether it is exported. */
export function assignment(call: SgNode): { nameNode: SgNode | null; exported: boolean } {
  let n: SgNode | null = call.parent();
  while (n && (n.is("as_expression") || n.is("satisfies_expression") || n.is("parenthesized_expression") || n.is("await_expression"))) n = n.parent();
  if (!n?.is("variable_declarator")) return { nameNode: null, exported: false };
  const nameNode = n.field("name");
  const exported = !!n.parent()?.parent()?.is("export_statement");
  return { nameNode: nameNode?.is("identifier") ? nameNode : null, exported };
}
