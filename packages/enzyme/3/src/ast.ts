// Small syntax helpers over tree-sitter's JavaScript/TypeScript grammars.

import type { SgNode } from "codemod/ast-grep";

/** The grammar a path parses with: TSX for JavaScript (JSX in .js files included), TypeScript for .ts. */
export function languageOf(path: string): string {
  return /\.(ts|mts|cts)$/.test(path) ? "typescript" : "tsx";
}

/** The target-relative path of the file `node` is in. */
export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
}

/** The named children of a node, comments left out. */
export function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

/** Every node of a subtree (comments and punctuation included), `node` first. */
export function walk(node: SgNode): SgNode[] {
  const out: SgNode[] = [];
  const stack = [node];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...n.children().reverse());
  }
  return out;
}

/** Whether two nodes are the same node (same range). */
export function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  if (!a || !b) return false;
  return a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index && a.kind() === b.kind();
}

/** Whether `inner` lies inside `outer` (or is it). */
export function contains(outer: SgNode, inner: SgNode): boolean {
  return outer.range().start.index <= inner.range().start.index && inner.range().end.index <= outer.range().end.index;
}

/** A string literal's value; templates without substitutions too. Null for anything else. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") {
    const t = node.text();
    if (!t.includes("\\")) return t.slice(1, -1);
    if (t.startsWith('"')) {
      try {
        return JSON.parse(t) as string;
      } catch {
        return null;
      }
    }
    return null;
  }
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } }) && !node.text().includes("\\")) return node.text().slice(1, -1);
  return null;
}

/** A property key's name: identifier, string or number key; null for computed keys. */
export function keyName(key: SgNode | null | undefined): string | null {
  if (!key) return null;
  if (key.kind() === "property_identifier" || key.kind() === "number") return key.text();
  return stringValue(key);
}

/** A call's argument nodes. */
export function callArgs(call: SgNode): SgNode[] {
  return named(call.field("arguments"));
}

/** An expression without `satisfies T`, `as T`, `!` or parentheses. */
export function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    const kind = current.kind();
    if (kind === "satisfies_expression" || kind === "as_expression" || kind === "non_null_expression" || kind === "parenthesized_expression")
      current = named(current)[0] ?? null;
    else return current;
  }
  return null;
}

export const FUNCTION_KINDS = new Set(["arrow_function", "function_expression", "function", "function_declaration", "generator_function", "generator_function_declaration", "method_definition"]);

/** The top-level statements of `node`'s file. */
export function topLevel(node: SgNode): SgNode[] {
  return named(node.getRoot().root());
}

/** The top-level statement `node` is in. */
export function statementOf(node: SgNode): SgNode {
  let current = node;
  for (let parent = current.parent(); parent && parent.kind() !== "program"; parent = parent.parent()) current = parent;
  return current;
}

/** The pairs of an object literal by key; null when it has spreads, computed or duplicate keys, or methods. Shorthands count, with the key as value. */
export function objectEntries(object: SgNode | null | undefined): { key: string; keyNode: SgNode; value: SgNode; pair: SgNode }[] | null {
  const o = unwrap(object);
  if (!o || o.kind() !== "object") return null;
  const out: { key: string; keyNode: SgNode; value: SgNode; pair: SgNode }[] = [];
  for (const pair of named(o)) {
    if (pair.kind() === "shorthand_property_identifier") {
      if (out.some((e) => e.key === pair.text())) return null;
      out.push({ key: pair.text(), keyNode: pair, value: pair, pair });
      continue;
    }
    if (pair.kind() !== "pair") return null;
    const keyNode = pair.field("key");
    const value = pair.field("value");
    const key = keyName(keyNode);
    if (key === null || !keyNode || !value || out.some((e) => e.key === key)) return null;
    out.push({ key, keyNode, value, pair });
  }
  return out;
}
