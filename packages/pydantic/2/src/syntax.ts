// Python syntax helpers shared by the readers. Nothing here knows Pydantic.

import type { SgNode } from "codemod/ast-grep";

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

/** `app/models.py:12`, for error messages. */
export function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

/** Parentheses around an expression don't change it. */
export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current?.is("parenthesized_expression")) current = namedChildren(current)[0] ?? null;
  return current;
}

/** The text of a plain string literal (no f-string holes), joined across implicit concatenation; null otherwise. */
export function stringValue(node: SgNode | null | undefined): string | null {
  const value = strip(node);
  if (!value) return null;
  if (value.is("concatenated_string")) {
    const parts = namedChildren(value).map(stringValue);
    return parts.every((p) => p !== null) ? parts.join("") : null;
  }
  if (!value.is("string")) return null;
  const start = value.children().find((c) => c.is("string_start"))?.text() ?? "";
  if (/f/i.test(start)) {
    if (value.children().some((c) => c.is("interpolation"))) return null;
  }
  const raw = /r/i.test(start);
  return value
    .children()
    .filter((c) => c.is("string_content") || c.is("escape_sequence"))
    .map((c) => (c.is("escape_sequence") && !raw ? unescape(c.text()) : c.text()))
    .join("");
}

function unescape(text: string): string {
  const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"', "0": "\0" };
  const key = text.slice(1);
  return simple[key] ?? text;
}

export interface Argument {
  /** The keyword, or null for a positional argument. */
  name: string | null;
  /** The `keyword_argument` or the positional expression. */
  node: SgNode;
  valueNode: SgNode;
}

/** A call's arguments in order. `*args` and `**kwargs` come as positional with their splat node. */
export function argumentsOf(call: SgNode | null | undefined): Argument[] {
  const list = call?.is("call") ? call.field("arguments") : call?.is("argument_list") ? call : null;
  if (!list || !list.is("argument_list")) return [];
  return namedChildren(list).map((node) =>
    node.is("keyword_argument")
      ? { name: node.field("name")?.text() ?? null, node, valueNode: node.field("value") ?? node }
      : { name: null, node, valueNode: node },
  );
}

export function keywordOf(call: SgNode | null | undefined, name: string): SgNode | null {
  return argumentsOf(call).find((a) => a.name === name)?.valueNode ?? null;
}

export function positionalOf(call: SgNode | null | undefined): SgNode[] {
  return argumentsOf(call).filter((a) => a.name === null).map((a) => a.valueNode);
}

/** `True`/`False` literals; null for anything else. */
export function boolValue(node: SgNode | null | undefined): boolean | null {
  const value = strip(node);
  if (value?.is("true")) return true;
  if (value?.is("false")) return false;
  return null;
}

/** The decorators on a function or class, outermost first. */
export function decoratorsOf(definition: SgNode): SgNode[] {
  const parent = definition.parent();
  if (!parent?.is("decorated_definition")) return [];
  return parent.children().filter((c) => c.is("decorator"));
}

/** The expression a decorator applies (`validator("a")`, `staticmethod`). */
export function decoratorExpression(decorator: SgNode): SgNode | null {
  return namedChildren(decorator)[0] ?? null;
}

/** A definition with its decorators: the `decorated_definition` when there is one. */
export function outerOf(definition: SgNode): SgNode {
  const parent = definition.parent();
  return parent?.is("decorated_definition") ? parent : definition;
}

/** The statements of a class body, with decorated definitions unwrapped to the definition. */
export function bodyStatements(classNode: SgNode): SgNode[] {
  const body = classNode.field("body");
  return namedChildren(body).map((s) => (s.is("decorated_definition") ? s.field("definition") ?? s : s));
}

/** `x: T = v`, `x: T` or `x = v` as a class-body statement: its assignment node, or null. */
export function assignmentOf(statement: SgNode): SgNode | null {
  if (!statement.is("expression_statement")) return null;
  const inner = namedChildren(statement)[0];
  return inner?.is("assignment") ? inner : null;
}

/** The enclosing function and class of a node, innermost first. */
export function enclosing(node: SgNode, kind: "function_definition" | "class_definition"): SgNode | null {
  return node.ancestors().find((a) => a.is(kind)) ?? null;
}

/** Parameter names of a function, in order (`*args`, `**kw` with their stars). */
export function parameterNames(fn: SgNode): string[] {
  return namedChildren(fn.field("parameters")).map((p) => {
    if (p.is("identifier")) return p.text();
    if (p.is("list_splat_pattern")) return `*${namedChildren(p)[0]?.text() ?? ""}`;
    if (p.is("dictionary_splat_pattern")) return `**${namedChildren(p)[0]?.text() ?? ""}`;
    const name = p.field("name") ?? namedChildren(p)[0];
    return name?.text() ?? p.text();
  });
}

/** The parameter nodes' name identifiers, in order. */
export function parameterNodes(fn: SgNode): SgNode[] {
  return namedChildren(fn.field("parameters")).map((p) => {
    if (p.is("identifier")) return p;
    if (p.is("list_splat_pattern") || p.is("dictionary_splat_pattern")) return namedChildren(p)[0] ?? p;
    return p.field("name") ?? namedChildren(p)[0] ?? p;
  });
}

/**
 * A cache per file: a node's `getRoot()` gives a new wrapper on every call,
 * so key by file name and check the text.
 */
export function perFile<T>(build: (root: SgNode) => T): (node: SgNode) => T {
  const cache = new Map<string, { text: string; value: T }>();
  return (node) => {
    const root = node.getRoot().root();
    const name = node.getRoot().filename();
    const text = root.text();
    const hit = cache.get(name);
    if (hit && hit.text === text) return hit.value;
    const value = build(root);
    cache.set(name, { text, value });
    return value;
  };
}

/** Whether `inner` lies within `outer` (or is it). */
export function within(inner: SgNode, outer: SgNode): boolean {
  const a = inner.range();
  const b = outer.range();
  return a.start.index >= b.start.index && a.end.index <= b.end.index && inner.getRoot().filename() === outer.getRoot().filename();
}

export function sameNode(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  if (!a || !b) return false;
  const x = a.range();
  const y = b.range();
  return x.start.index === y.start.index && x.end.index === y.end.index && a.kind() === b.kind() && a.getRoot().filename() === b.getRoot().filename();
}
