// Small syntax helpers over tree-sitter's JavaScript/TypeScript grammars.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

export const SOURCE_EXTENSIONS = ["ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts"];

/** The grammar a path parses with: TSX for JavaScript (JSX in .js files included), TypeScript for .ts. */
export function languageOf(path: string): string {
  return /\.(ts|mts|cts)$/.test(path) ? "typescript" : "tsx";
}

const roots = new Map<string, SgNode>();

/** The root of a target file, parsed once per worker (workers are fresh for every step). */
export function rootOf(path: string): SgNode {
  let root = roots.get(path);
  if (!root) {
    root = parse({ text: files.read(path), path }, { language: languageOf(path) }).root();
    roots.set(path, root);
  }
  return root;
}

/** A file's text, or undefined when it doesn't exist. */
export function readText(path: string): string | undefined {
  try {
    return files.exists(path) ? files.read(path) : undefined;
  } catch {
    return undefined;
  }
}

/** The target-relative path of the file `node` is in. */
export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
}

/** `src/a.test.ts:12`: where a node is, for messages. */
export function where(node: SgNode): string {
  return `${fileOf(node)}:${node.range().start.line + 1}`;
}

/** The named children of a node, comments left out. */
export function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

/** Every named node of a subtree, `node` first. */
export function walk(node: SgNode): SgNode[] {
  const out: SgNode[] = [];
  const next = (n: SgNode) => {
    out.push(n);
    for (const c of n.children()) if (c.isNamed()) next(c);
  };
  next(node);
  return out;
}

/** Whether two nodes are the same node (same file, same range). */
export function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  if (!a || !b) return false;
  return a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index && fileOf(a) === fileOf(b);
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
    if (t.startsWith('"')) {
      try {
        return JSON.parse(t) as string;
      } catch {
        return null;
      }
    }
    if (/^'[^'\\\r\n]*'$/.test(t)) return t.slice(1, -1);
    return t.slice(1, -1);
  }
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return node.text().slice(1, -1);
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

export const FUNCTION_KINDS = new Set(["arrow_function", "function_expression", "function", "function_declaration", "generator_function", "method_definition"]);

/** What a function returns when its body is one expression or one `return`; null otherwise. */
export function returnedExpression(fn: SgNode): SgNode | null {
  let body = fn.field("body");
  if (!body) return null;
  if (body.kind() === "statement_block") {
    const statements = named(body);
    if (statements.length !== 1 || statements[0].kind() !== "return_statement") return null;
    body = named(statements[0])[0] ?? null;
  }
  return unwrap(body);
}

/** Whether a function takes no parameters. */
export function takesNoParameters(fn: SgNode): boolean {
  return !fn.field("parameter") && named(fn.field("parameters")).length === 0;
}

export type Static = null | boolean | string | number | Static[] | { [key: string]: Static };

/** A literal's value (objects, arrays, strings, numbers, booleans, null), or throws naming what isn't static. */
export function staticValue(node: SgNode): Static {
  const n = unwrap(node)!;
  const fail = (): never => {
    throw new Error(`not a static value: ${n.text().slice(0, 40)}`);
  };
  switch (n.kind()) {
    case "object": {
      const out: { [key: string]: Static } = Object.create(null);
      for (const pair of named(n)) {
        const key = keyName(pair.field("key"));
        const value = pair.field("value");
        if (pair.kind() !== "pair" || key === null || !value || Object.hasOwn(out, key)) fail();
        out[key!] = staticValue(value!);
      }
      return out;
    }
    case "array":
      if (n.children().some((c, i, all) => c.kind() === "," && ["[", ","].includes(all[i - 1]?.kind() ?? ""))) fail();
      return named(n).map(staticValue);
    case "string": {
      const v = stringValue(n);
      return v === null ? fail() : v;
    }
    case "number": {
      const v = Number(n.text());
      return Number.isFinite(v) ? v : fail();
    }
    case "unary_expression": {
      if (n.text().startsWith("-") && named(n)[0]?.kind() === "number") return -Number(named(n)[0].text());
      return fail();
    }
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    default:
      return fail();
  }
}

/** `staticValue`, or undefined when the node isn't static. */
export function tryStatic(node: SgNode | null | undefined): Static | undefined {
  if (!node) return undefined;
  try {
    return staticValue(node);
  } catch {
    return undefined;
  }
}

/** The pairs of an object literal by key; null when it has spreads, computed or duplicate keys, shorthands or methods. */
export function objectEntries(object: SgNode | null | undefined): { key: string; keyNode: SgNode; value: SgNode; pair: SgNode }[] | null {
  const o = unwrap(object);
  if (!o || o.kind() !== "object") return null;
  const out: { key: string; keyNode: SgNode; value: SgNode; pair: SgNode }[] = [];
  for (const pair of named(o)) {
    if (pair.kind() !== "pair") return null;
    const keyNode = pair.field("key");
    const value = pair.field("value");
    const key = keyName(keyNode);
    if (key === null || !keyNode || !value || out.some((e) => e.key === key)) return null;
    out.push({ key, keyNode, value, pair });
  }
  return out;
}

/** The top-level statements of `node`'s file. */
export function topLevel(node: SgNode): SgNode[] {
  return named(node.getRoot().root());
}
