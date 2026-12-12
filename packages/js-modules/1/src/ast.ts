import type { SgNode, SgRoot } from "codemod/ast-grep";

export type Node = SgNode;

/** Every node under `root`, `root` first, in source order. */
export function walk(root: Node): Node[] {
  const found: Node[] = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    found.push(node);
    const children = node.children();
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!);
  }
  return found;
}

/** A stable key for a node: its byte range. */
export function key(node: Node): string {
  const { start, end } = node.range();
  return `${start.index}:${end.index}`;
}

export function same(a: Node | null | undefined, b: Node | null | undefined): boolean {
  return !!a && !!b && key(a) === key(b);
}

/** Named children that aren't comments. */
export function named(node: Node): Node[] {
  return node.children().filter((child) => child.isNamed() && child.kind() !== "comment");
}

export function hasComment(node: Node): boolean {
  return walk(node).some((child) => child.kind() === "comment");
}

export function is(node: Node | null | undefined, kind: string): boolean {
  return !!node && node.kind() === kind;
}

export function isIdentifier(node: Node | null | undefined, name: string): boolean {
  return !!node && node.kind() === "identifier" && node.text() === name;
}

/** Whether a call or member expression has `?.` in it. */
export function optional(node: Node): boolean {
  return node.children().some((child) => child.kind() === "optional_chain" || child.text() === "?.");
}

/** The program node of a root or node. */
export function programOf(node: Node | SgRoot): Node {
  const root = "root" in node && typeof (node as SgRoot).root === "function" ? (node as SgRoot).root() : (node as Node);
  let top = root;
  for (let p = top.parent(); p; p = p.parent()) top = p;
  return top;
}

/** The path of the file a node is in, relative to the target. */
export function fileOf(node: Node): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
}

/** The value of a plain string literal (no escapes, no substitutions), else null. */
export function stringValue(node: Node | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") {
    const text = node.text();
    const body = text.slice(1, -1);
    return body.includes("\\") ? null : body;
  }
  if (node.kind() === "template_string" && !node.children().some((c) => c.kind() === "template_substitution")) {
    const body = node.text().slice(1, -1);
    return body.includes("\\") ? null : body;
  }
  return null;
}

function isStatement(node: Node): boolean {
  const kind = node.kind();
  return kind.endsWith("_statement") || kind.endsWith("_declaration") || kind === "statement_block";
}

/** The statement a node is in: the nearest statement or declaration that holds it (or itself). */
export function statementOf(node: Node): Node {
  for (let p: Node | null = node; p; p = p.parent()) if (isStatement(p)) return p;
  return node;
}

/** Whether a node is a direct child of the program. */
export function isTopLevel(statement: Node): boolean {
  return statement.parent()?.kind() === "program";
}

export const FUNCTION_KINDS = new Set([
  "function_declaration", "function_expression", "function", "generator_function", "generator_function_declaration",
  "arrow_function", "method_definition",
]);

/** Whether a node is inside a function (any kind, arrows included). */
export function inFunction(node: Node): boolean {
  for (let p = node.parent(); p; p = p.parent()) if (FUNCTION_KINDS.has(p.kind())) return true;
  return false;
}

export const RESERVED = new Set(
  ("await break case catch class const continue debugger default delete do else enum export extends " +
    "false finally for function if implements import in instanceof interface let new null package private " +
    "protected public return static super switch this throw true try typeof var void while with yield").split(" "),
);

/** Whether `name` can be an ESM binding or `export const` name. */
export function bindable(name: string): boolean {
  return /^[$A-Z_a-z][$\w]*$/.test(name) && !RESERVED.has(name) && name !== "eval" && name !== "arguments";
}
