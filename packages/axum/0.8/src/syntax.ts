import type { SgNode } from "codemod/ast-grep";

export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename?.() ?? node.getRoot().filename();
}

/** `file:line:column` of a node, for messages. */
export function where(node: SgNode): string {
  const { start } = node.range();
  return `${fileOf(node)}:${start.line + 1}:${start.column + 1}`;
}

/** A stable identity for a node within its file. */
export function keyOf(node: SgNode): string {
  const { start, end } = node.range();
  return `${fileOf(node)}:${start.index}:${end.index}:${node.kind()}`;
}

/** Each node once, in file order. */
export function uniqueNodes(nodes: Iterable<SgNode>): SgNode[] {
  const seen = new Map<string, SgNode>();
  for (const n of nodes) seen.set(keyOf(n), n);
  return [...seen.values()].sort((a, b) => fileOf(a).localeCompare(fileOf(b)) || a.range().start.index - b.range().start.index);
}

/** Per-file memo: `getRoot()` gives a new wrapper on each call, so key by file name and check the text. */
export function perFile<T>(compute: (root: SgNode) => T): (node: SgNode) => T {
  const cache = new Map<string, { text: string; value: T }>();
  return (node) => {
    const root = node.getRoot();
    const name = root.filename();
    const text = root.source();
    const hit = cache.get(name);
    if (hit && hit.text === text) return hit.value;
    const value = compute(root.root());
    cache.set(name, { text, value });
    return value;
  };
}

/** The text a string literal (plain or raw) holds, or null for anything else. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.is("string_literal")) {
    const text = node.text();
    return text.slice(1, -1).replace(/\\(.)/g, (_, c: string) => ({ n: "\n", t: "\t", r: "\r", "0": "\0" })[c] ?? c);
  }
  if (node.is("raw_string_literal")) {
    const m = /^r(#*)"([^]*)"\1$/.exec(node.text());
    return m ? m[2] : null;
  }
  return null;
}

/** Where the text of a string literal is: inside its quotes. */
export function contentRange(node: SgNode): { start: number; end: number } {
  const { start, end } = node.range();
  if (node.is("raw_string_literal")) {
    const hashes = /^r(#*)"/.exec(node.text())![1].length;
    return { start: start.index + 2 + hashes, end: end.index - 1 - hashes };
  }
  return { start: start.index + 1, end: end.index - 1 };
}

/** A method call's parts: `recv.name::<T>(args)`, or null when `node` is not one. */
export function methodCall(node: SgNode | null | undefined): { receiver: SgNode; name: string; args: SgNode[]; nameNode: SgNode } | null {
  if (!node?.is("call_expression")) return null;
  let fn = node.field("function");
  if (fn?.is("generic_function")) fn = fn.field("function");
  if (!fn?.is("field_expression")) return null;
  const nameNode = fn.field("field")!;
  return { receiver: fn.field("value")!, name: nameNode.text(), args: argsOf(node), nameNode };
}

/** A call's arguments, without punctuation and attributes. */
export function argsOf(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((c) => c.isNamed() && !c.is("attribute_item") && !c.is("line_comment") && !c.is("block_comment"));
}

/** The method call `node` is the receiver of (`node.name(...)`), or null. */
export function callOn(node: SgNode): { call: SgNode; name: string; args: SgNode[] } | null {
  let fieldExpr = node.parent();
  if (!fieldExpr?.is("field_expression") || fieldExpr.field("value")?.range().start.index !== node.range().start.index) return null;
  let call = fieldExpr.parent();
  if (call?.is("generic_function")) call = call.parent();
  if (!call?.is("call_expression")) return null;
  return { call, name: fieldExpr.field("field")!.text(), args: argsOf(call) };
}

/** Strip parentheses, references and `.clone()`: the value an expression passes on. */
export function unwrap(node: SgNode): SgNode {
  let n = node;
  for (;;) {
    if (n.is("parenthesized_expression")) n = n.children().find((c) => c.isNamed())!;
    else if (n.is("reference_expression")) n = n.field("value")!;
    else if (methodCall(n)?.name === "clone" && methodCall(n)!.args.length === 0) n = methodCall(n)!.receiver;
    else return n;
  }
}

/** The innermost function item or closure around a node (the node itself counts). */
export function enclosingFunction(node: SgNode): SgNode | null {
  for (let n: SgNode | null = node; n; n = n.parent()) if (n.is("function_item") || n.is("closure_expression")) return n;
  return null;
}

/** The innermost `fn` item around a node. */
export function enclosingFn(node: SgNode): SgNode | null {
  for (let n: SgNode | null = node; n; n = n.parent()) if (n.is("function_item")) return n;
  return null;
}

/** Attributes written before an item (`#[...]` siblings, skipping comments). */
export function attributesOf(item: SgNode): SgNode[] {
  const attrs: SgNode[] = [];
  for (let prev = item.prev(); prev; prev = prev.prev()) {
    if (prev.is("attribute_item")) attrs.unshift(prev);
    else if (!prev.is("line_comment") && !prev.is("block_comment")) break;
  }
  return attrs;
}

/** The path an attribute names (`async_trait`, `axum::async_trait`) and its arguments token tree. */
export function attributeParts(attr: SgNode): { pathNode: SgNode; args: SgNode | null } | null {
  const inner = attr.children().find((c) => c.is("attribute"));
  const pathNode = inner?.children().find((c) => c.isNamed());
  if (!inner || !pathNode) return null;
  return { pathNode, args: inner.field("arguments") };
}

/** A function's value: its body's tail expression and each `return` value. */
export function returnedValues(fn: SgNode): SgNode[] {
  const body = fn.field("body");
  if (!body) return [];
  if (!body.is("block")) return [body];
  const values: SgNode[] = [];
  const tail = tailOf(body);
  if (tail) values.push(...branchesOf(tail));
  for (const ret of body.findAll({ rule: { kind: "return_expression" } })) {
    if (enclosingFunction(ret)?.range().start.index !== fn.range().start.index) continue;
    const value = ret.children().find((c) => c.isNamed());
    if (value) values.push(...branchesOf(value));
  }
  return values;
}

function tailOf(block: SgNode): SgNode | null {
  const last = block.children().filter((c) => c.isNamed() && !c.is("line_comment") && !c.is("block_comment")).at(-1);
  if (!last || last.is("expression_statement") || last.is("let_declaration") || String(last.kind()).endsWith("_item")) {
    // A block-like expression (if, match) as the last statement is the tail too.
    const inner = last?.is("expression_statement") ? last.children().find((c) => c.isNamed()) : null;
    if (inner && (inner.is("if_expression") || inner.is("match_expression") || inner.is("block")) && !last!.text().trimEnd().endsWith(";")) return inner;
    return null;
  }
  return last;
}

/** The values an `if`/`match`/block expression can end with. */
function branchesOf(node: SgNode): SgNode[] {
  if (node.is("block")) {
    const tail = tailOf(node);
    return tail ? branchesOf(tail) : [];
  }
  if (node.is("if_expression")) {
    const out = [...branchesOf(node.field("consequence")!)];
    const alt = node.field("alternative")?.children().find((c) => c.isNamed());
    if (alt) out.push(...branchesOf(alt));
    return out;
  }
  if (node.is("match_expression")) {
    return node.field("body")!.findAll({ rule: { kind: "match_arm" } }).flatMap((arm) => {
      const value = arm.field("value");
      return value ? branchesOf(value) : [];
    });
  }
  return [node];
}

/** The pattern's plain binding name (`x`, `mut x`), or null for a destructuring pattern. */
export function bindingName(pattern: SgNode | null | undefined): string | null {
  if (!pattern) return null;
  if (pattern.is("identifier")) return pattern.text();
  if (pattern.is("mut_pattern")) return bindingName(pattern.children().find((c) => c.isNamed() && !c.is("mutable_specifier")));
  return null;
}

/** Text with the indentation of `node`'s line. */
export function indentOf(node: SgNode): string {
  const source = node.getRoot().source();
  const start = source.lastIndexOf("\n", node.range().start.index - 1) + 1;
  return /^[ \t]*/.exec(source.slice(start))![0];
}

/** The parameter of `at`'s function (or a closure around it) that binds `name`. */
export function parameterOf(name: string, at: SgNode): SgNode | null {
  for (let n: SgNode | null = at; n; n = n.parent()) {
    if (!n.is("function_item") && !n.is("closure_expression")) continue;
    for (const param of n.field("parameters")?.children() ?? []) {
      const pattern = param.is("parameter") ? param.field("pattern") : param.is("identifier") || param.is("mut_pattern") ? param : null;
      if (bindingName(pattern) === name) return param;
    }
    if (n.is("function_item")) return null;
  }
  return null;
}
