import type { SgNode } from "codemod/ast-grep";

/** `file:line:column` of `node`, for error messages. */
export function where(node: SgNode): string {
  const { start } = node.range();
  return `${fileOf(node)}:${start.line + 1}:${start.column + 1}`;
}

/** The file `node` is in, relative to the target. */
export function fileOf(node: SgNode): string {
  const root = node.getRoot();
  return root.relativeFilename?.() ?? root.filename();
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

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

export function isFunction(node: SgNode | null | undefined): node is SgNode {
  return !!node && (node.is("arrow_function") || node.is("function_expression"));
}

/** What a function returns: its expression body, or its body's first `return`. */
export function returned(fn: SgNode): SgNode | null {
  const body = fn.field("body");
  if (!body) return null;
  if (!body.is("statement_block")) return unwrap(body);
  const value = body.children().find((s) => s.is("return_statement"))?.child(1);
  return value ? unwrap(value) : null;
}

/** A function's parameter list as written, without the parentheses: `t, { eq }`. */
export function paramsText(fn: SgNode): string {
  const single = fn.field("parameter");
  if (single) return single.text();
  return fn.field("parameters")?.text().replace(/^\(|\)$/g, "") ?? "";
}

/** A function's parameter patterns, in order. */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  return (fn.field("parameters")?.children() ?? [])
    .filter((n) => n.isNamed() && !n.is("comment"))
    .map((p) => (p.is("required_parameter") || p.is("optional_parameter") ? (p.field("pattern") ?? p) : p));
}

/** The members of an object literal, comments left out. */
export function members(object: SgNode): SgNode[] {
  return object.children().filter((c) => c.isNamed() && !c.is("comment"));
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

/** The module a local name is imported from as a namespace (`import * as schema from "./schema"`), or null. */
export function namespaceModule(node: SgNode, name: string): string | null {
  for (const statement of node.getRoot().root().findAll({ rule: { kind: "import_statement" } })) {
    const ns = statement.find({ rule: { kind: "namespace_import" } });
    if (ns && ns.find({ rule: { kind: "identifier" } })?.text() === name) return unquote(statement.field("source")!.text());
  }
  return null;
}
