// Python syntax helpers: arguments, strings, assignments, enclosing scopes.
import type { SgNode, SgRoot } from "codemod/ast-grep";

/** The file a node is in, as the step names it. */
export function fileOf(node: SgNode): string {
  return node.getRoot().filename();
}

/** `file:line:column` of a node, 1-based, for error messages. */
export function where(node: SgNode): string {
  const { line, column } = node.range().start;
  return `${fileOf(node)}:${line + 1}:${column + 1}`;
}

/**
 * A cache per file: `node.getRoot()` gives a new object on each call, so the
 * key is the file name, checked against the file's text.
 */
export function perFile<T>(compute: (root: SgNode) => T): (node: SgNode) => T {
  const cache = new Map<string, { text: string; value: T }>();
  return (node) => {
    const root = rootOf(node);
    const name = fileOf(node);
    const text = root.text();
    const hit = cache.get(name);
    if (hit && hit.text === text) return hit.value;
    const value = compute(root);
    cache.set(name, { text, value });
    return value;
  };
}

/** The `module` node of a node's file. */
export function rootOf(node: SgNode): SgNode {
  return (node.getRoot() as SgRoot).root();
}

/** A string literal's value (no f-string holes, concatenations joined), else null. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.is("concatenated_string")) {
    const parts = node.children().filter((c) => c.is("string")).map(stringValue);
    return parts.every((p) => p !== null) ? parts.join("") : null;
  }
  if (!node.is("string")) return null;
  if (node.children().some((c) => c.is("interpolation"))) return null;
  return node.children().filter((c) => c.is("string_content")).map((c) => c.text()).join("");
}

export function isString(node: SgNode | null | undefined): boolean {
  return !!node && (node.is("string") || node.is("concatenated_string"));
}

/** A call's arguments: positional (in order), keyword (by name), and whether it has `*args` or `**kwargs`. */
export interface Args {
  positional: SgNode[];
  keywords: Map<string, SgNode>;
  /** The `keyword_argument` nodes, by name. */
  keywordNodes: Map<string, SgNode>;
  splat: boolean;
  listNode: SgNode | null;
}

export function argsOf(call: SgNode): Args {
  const list = call.field("arguments");
  const args: Args = { positional: [], keywords: new Map(), keywordNodes: new Map(), splat: false, listNode: list?.is("argument_list") ? list : null };
  if (!list?.is("argument_list")) {
    if (list) args.positional.push(list); // a generator expression
    return args;
  }
  for (const child of list.children()) {
    if (!child.isNamed() || child.is("comment")) continue;
    if (child.is("keyword_argument")) {
      const name = child.field("name")?.text();
      const value = child.field("value");
      if (name && value) {
        args.keywords.set(name, value);
        args.keywordNodes.set(name, child);
      }
    } else if (child.is("list_splat") || child.is("dictionary_splat")) {
      args.splat = true;
    } else {
      args.positional.push(child);
    }
  }
  return args;
}

/** A keyword argument's value, else the positional argument at `index`, else null. */
export function argument(call: SgNode, keyword: string, index?: number): SgNode | null {
  const args = argsOf(call);
  return args.keywords.get(keyword) ?? (index === undefined ? null : args.positional[index] ?? null);
}

/** `True`/`False` literal value, else null. */
export function boolValue(node: SgNode | null | undefined): boolean | null {
  if (!node) return null;
  if (node.is("true")) return true;
  if (node.is("false")) return false;
  return null;
}

/** Strip parentheses and `await`. */
export function unwrap(node: SgNode): SgNode {
  let n = node;
  while (n.is("parenthesized_expression") || n.is("await")) {
    const inner = n.children().find((c) => c.isNamed() && !c.is("comment"));
    if (!inner) break;
    n = inner;
  }
  return n;
}

/** The name an expression is assigned to (`x = <call>`, `x: T = <call>`), with the assignment. */
export function assignmentOf(value: SgNode): { assignment: SgNode; nameNode: SgNode | null; annotationNode: SgNode | null } | null {
  let n: SgNode | null = value.parent();
  let child = value;
  while (n && (n.is("parenthesized_expression") || n.is("await"))) {
    child = n;
    n = n.parent();
  }
  if (!n?.is("assignment") || n.field("right")?.id() !== child.id()) return null;
  const left = n.field("left");
  return { assignment: n, nameNode: left?.is("identifier") || left?.is("attribute") ? left : null, annotationNode: n.field("type") };
}

/** The class a node is directly in (its body), or null. */
export function enclosingClass(node: SgNode): SgNode | null {
  for (const a of node.ancestors()) {
    if (a.is("class_definition")) return a;
  }
  return null;
}

/** The function a node is in, or null. */
export function enclosingFunction(node: SgNode): SgNode | null {
  for (const a of node.ancestors()) {
    if (a.is("function_definition") || a.is("lambda")) return a;
    if (a.is("class_definition")) return null;
  }
  return null;
}

/** The statements of a class body (decorated definitions unwrapped). */
export function classStatements(cls: SgNode): SgNode[] {
  const body = cls.field("body");
  if (!body) return [];
  const out: SgNode[] = [];
  for (const s of body.children()) {
    if (s.is("expression_statement")) {
      const inner = s.children().find((c) => c.isNamed());
      if (inner) out.push(inner);
    } else if (s.isNamed() && !s.is("comment")) out.push(s);
  }
  return out;
}

/** A decorated definition's decorators' expressions, for a class or function node. */
export function decoratorsOf(def: SgNode): SgNode[] {
  const parent = def.parent();
  if (!parent?.is("decorated_definition")) return [];
  return parent.children().filter((c) => c.is("decorator")).map((d) => d.children().find((c) => c.isNamed())!).filter(Boolean);
}

/** The superclass expressions of a class. */
export function superclassesOf(cls: SgNode): SgNode[] {
  const list = cls.field("superclasses");
  if (!list) return [];
  return list.children().filter((c) => c.isNamed() && !c.is("keyword_argument") && !c.is("comment"));
}

/** The method's name when `call` is `<object>.<name>(...)`, else null. */
export function methodName(call: SgNode): string | null {
  const fn = call.field("function");
  return fn?.is("attribute") ? fn.field("attribute")?.text() ?? null : null;
}

/** `<object>` of `<object>.<name>(...)`, else null. */
export function receiverOf(call: SgNode): SgNode | null {
  const fn = call.field("function");
  return fn?.is("attribute") ? fn.field("object") : null;
}

/** The call whose function is `node` (`node(...)`), else null. */
export function callOf(node: SgNode): SgNode | null {
  const parent = node.parent();
  return parent?.is("call") && parent.field("function")?.id() === node.id() ? parent : null;
}

/** For a call `x.m(...)`, the call `x.m(...).n(...)` it is the receiver of, with `n`. */
export function nextInChain(call: SgNode): { call: SgNode; method: string } | null {
  const attr = call.parent();
  if (!attr?.is("attribute") || attr.field("object")?.id() !== call.id()) return null;
  const next = callOf(attr);
  const method = attr.field("attribute")?.text();
  return next && method ? { call: next, method } : null;
}

/** The type inside `Optional[T]`, `T | None`, `"T"`, else the annotation's expression itself. */
export function annotationCore(annotation: SgNode): SgNode {
  let n = annotation.is("type") ? annotation.children().find((c) => c.isNamed()) ?? annotation : annotation;
  for (;;) {
    if (n.is("binary_operator")) {
      const sides = [n.field("left"), n.field("right")].filter((s): s is SgNode => !!s && !s.is("none"));
      if (sides.length === 1) { n = sides[0]!; continue; }
    }
    if (n.is("generic_type") || n.is("subscript")) {
      const head = n.is("subscript") ? n.field("value") : n.children()[0];
      if (head && /^(typing\.)?Optional$/.test(head.text())) {
        const inner = n.is("subscript") ? n.field("subscript") : n.find({ rule: { kind: "type_parameter" } })?.children().find((c) => c.isNamed());
        if (inner) { n = inner.is("type") ? inner.children().find((c) => c.isNamed()) ?? inner : inner; continue; }
      }
    }
    return n;
  }
}

/** Indentation (spaces) of the line a node starts on. */
export function indentOf(node: SgNode): string {
  const text = rootOf(node).text();
  const start = node.range().start.index;
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))![0];
}
