// Small syntax helpers over tree-sitter's TSX and TypeScript grammars, and the target's files.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

export type Static = null | boolean | string | number | Static[] | { [key: string]: Static };
export type Dict = { [key: string]: Static };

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

export function dirOf(path: string): string {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
}

export function join(dir: string, name: string): string {
  return dir === "." || dir === "" ? name : `${dir}/${name}`;
}

/** The grammar a config parses with: TypeScript for .ts/.mts/.cts, TSX for JavaScript. */
export function languageOf(path: string): "typescript" | "tsx" {
  return /\.[cm]?ts$/.test(path) ? "typescript" : "tsx";
}

/** A target file's root. */
export function rootOf(path: string): SgNode {
  return parse({ text: files.read(path), path }, { language: languageOf(path) }).root();
}

/** The named children of a node, comments left out. */
export function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

/** An expression without parentheses, `as T`, `satisfies T` or `!`. */
export function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    const kind = current.kind();
    if (kind === "parenthesized_expression" || kind === "as_expression" || kind === "satisfies_expression" || kind === "non_null_expression") current = named(current)[0] ?? null;
    else return current;
  }
  return null;
}

/** A string literal's value (escapes included); templates without substitutions too. Null for anything else. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  const t = node.text();
  if (node.kind() === "string") {
    const inner = t.slice(1, -1);
    if (!inner.includes("\\")) return inner;
    try {
      return JSON.parse(`"${t.startsWith("'") ? inner.replace(/\\'/g, "'").replace(/(^|[^\\])"/g, '$1\\"') : inner}"`) as string;
    } catch {
      return null;
    }
  }
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } }) && !t.includes("\\")) return t.slice(1, -1);
  return null;
}

/** A property key's name: identifier, string or number keys; null for computed keys. */
export function keyName(key: SgNode | null | undefined): string | null {
  if (!key) return null;
  if (key.kind() === "property_identifier" || key.kind() === "number") return key.text();
  return stringValue(key);
}

/** A literal's value (objects, arrays, strings, numbers, booleans, null), or undefined when it isn't one. */
export function tryStatic(node: SgNode | null | undefined): Static | undefined {
  const n = unwrap(node);
  if (!n) return undefined;
  switch (n.kind()) {
    case "object": {
      const out: Dict = Object.create(null);
      for (const pair of named(n)) {
        const key = pair.kind() === "pair" ? keyName(pair.field("key")) : null;
        if (key === null || Object.hasOwn(out, key)) return undefined;
        const v = tryStatic(pair.field("value"));
        if (v === undefined) return undefined;
        out[key] = v;
      }
      return out;
    }
    case "array": {
      const out: Static[] = [];
      for (const c of named(n)) {
        const v = tryStatic(c);
        if (v === undefined) return undefined;
        out.push(v);
      }
      return out;
    }
    case "string":
    case "template_string":
      return stringValue(n) ?? undefined;
    case "number": {
      const v = Number(n.text());
      return Number.isFinite(v) ? v : undefined;
    }
    case "unary_expression": {
      const arg = named(n)[0];
      return n.text().startsWith("-") && arg?.kind() === "number" ? -Number(arg.text()) : undefined;
    }
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    default:
      return undefined;
  }
}

export interface Entry {
  key: string;
  keyNode: SgNode;
  value: SgNode;
  pair: SgNode;
}

/** An object literal's pairs by key, and whether it also has spreads, computed keys, shorthands or methods. */
export function entriesOf(object: SgNode): { entries: Entry[]; opaque: boolean } {
  const entries: Entry[] = [];
  let opaque = false;
  for (const pair of named(object)) {
    const keyNode = pair.kind() === "pair" ? pair.field("key") : null;
    const key = keyName(keyNode);
    const value = pair.field("value");
    if (key === null || !keyNode || !value) {
      if (pair.kind() === "shorthand_property_identifier") entries.push({ key: pair.text(), keyNode: pair, value: pair, pair });
      else opaque = true;
      continue;
    }
    entries.push({ key, keyNode, value, pair });
  }
  return { entries, opaque };
}

/** Whether a property key needs quotes. */
export function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}
