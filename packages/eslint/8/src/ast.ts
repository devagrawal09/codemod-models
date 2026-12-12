// Small syntax helpers: tree-sitter's TSX (JavaScript), JSON and YAML grammars, and the target's files.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

export type Static = null | boolean | string | number | Static[] | { [key: string]: Static };
export type Dict = { [key: string]: Static };

/** Thrown by the readers below; its message says what a static read can't take. */
export class Unreadable extends Error {}

export function fail(message: string): never {
  throw new Unreadable(message);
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

export function dirOf(path: string): string {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
}

export function join(dir: string, name: string): string {
  return dir === "." || dir === "" ? name : `${dir}/${name}`;
}

/** The grammar a config file parses with. */
export function languageOf(path: string): "tsx" | "json" | "yaml" {
  const name = path.split("/").at(-1) ?? path;
  if (name.endsWith(".json")) return "json";
  if (name === ".eslintrc" || /\.ya?ml$/.test(name)) return "yaml";
  return "tsx";
}

/** A target file's root, parsed with its config grammar. */
export function rootOf(path: string): SgNode {
  return parse({ text: files.read(path), path }, { language: languageOf(path) }).root();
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

/** A JavaScript string literal's value (escapes included); templates without substitutions too. Null for anything else. */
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

/** A JavaScript literal's value (objects, arrays, strings, numbers, booleans, null); throws `Unreadable` naming what isn't one. */
export function jsValue(node: SgNode): Static {
  const n = unwrap(node)!;
  const nope = (): never => fail(`not a literal: ${n.text().slice(0, 40).replace(/\s+/g, " ")}`);
  switch (n.kind()) {
    case "object": {
      const out: Dict = Object.create(null);
      for (const pair of named(n)) {
        if (pair.kind() !== "pair") fail(`spreads, methods or shorthands: ${pair.text().slice(0, 40)}`);
        const key = keyName(pair.field("key"));
        if (key === null) fail(`a computed key: ${pair.field("key")?.text()}`);
        if (Object.hasOwn(out, key!)) fail(`a duplicate key: ${key}`);
        out[key!] = jsValue(pair.field("value")!);
      }
      return out;
    }
    case "array":
      if (n.children().some((c, i, all) => c.kind() === "," && ["[", ","].includes(all[i - 1]?.kind() ?? ""))) fail("a sparse array");
      return named(n).map(jsValue);
    case "string":
    case "template_string": {
      const v = stringValue(n);
      return v === null ? nope() : v;
    }
    case "number": {
      const v = Number(n.text());
      return Number.isFinite(v) ? v : nope();
    }
    case "unary_expression": {
      const arg = named(n)[0];
      if (n.text().startsWith("-") && arg?.kind() === "number" && Number.isFinite(Number(arg.text()))) return -Number(arg.text());
      return nope();
    }
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    default:
      return nope();
  }
}

/** A JSON document's value; throws `Unreadable` on syntax errors and duplicate keys. */
export function jsonValue(node: SgNode): Static {
  const n = node.kind() === "document" ? named(node)[0] : node;
  if (!n) fail("an empty JSON file");
  switch (n.kind()) {
    case "object": {
      const out: Dict = Object.create(null);
      for (const pair of named(n)) {
        if (pair.kind() !== "pair") fail("JSON syntax errors");
        const key = JSON.parse(pair.field("key")!.text()) as string;
        if (Object.hasOwn(out, key)) fail(`a duplicate key: ${key}`);
        out[key] = jsonValue(pair.field("value")!);
      }
      return out;
    }
    case "array":
      return named(n).map(jsonValue);
    case "string":
    case "number":
      try {
        return JSON.parse(n.text());
      } catch {
        return fail(`not JSON: ${n.text()}`);
      }
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    default:
      return fail("JSON syntax errors");
  }
}

/** One indentation-stripped block scalar (`|`, `>`, with `-` or `+` chomping). */
function blockScalar(text: string): string {
  const [head, ...rest] = text.split("\n");
  const m = /^([|>])([+-]?)\s*(#.*)?$/.exec(head.trim());
  if (!m) fail(`a block scalar header the model doesn't read: ${head}`);
  const indent = Math.min(...rest.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  const lines = rest.map((l) => l.slice(indent).replace(/\r$/, ""));
  while (lines.length && !lines.at(-1)!.trim()) lines.pop();
  const body = m![1] === "|" ? lines.join("\n") : lines.reduce((acc, l, i) => (i === 0 ? l : acc + (l === "" ? "\n" : acc.endsWith("\n") ? l : " " + l)), "");
  return m![2] === "-" ? body : body + "\n";
}

/** A plain or single-quoted multi-line scalar, folded the way YAML folds it. */
function fold(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .reduce((acc, l, i) => (i === 0 ? l : l === "" ? acc + "\n" : acc.endsWith("\n") ? acc + l : acc + " " + l), "");
}

/**
 * A YAML document's value, read the way js-yaml's default (core) schema
 * reads it; throws `Unreadable` on anchors, aliases, tags, several documents
 * and syntax errors.
 */
export function yamlValue(node: SgNode): Static {
  const k = node.kind();
  const xs = named(node);
  const t = node.text();
  switch (k) {
    case "stream": {
      const docs = xs.filter((d) => named(d).length);
      if (docs.length > 1) fail("several YAML documents");
      return docs.length ? yamlValue(docs[0]) : null;
    }
    case "document":
    case "block_node":
    case "flow_node":
    case "plain_scalar":
    case "block_sequence_item": {
      if (xs.some((c) => c.kind() === "anchor" || c.kind() === "tag" || c.kind() === "alias")) fail("YAML anchors, aliases or tags");
      if (xs.length === 0) return null;
      if (xs.length !== 1) fail(`YAML the model doesn't read: ${t.slice(0, 40)}`);
      return yamlValue(xs[0]);
    }
    case "block_mapping":
    case "flow_mapping": {
      const out: Dict = Object.create(null);
      for (const pair of xs) {
        if (pair.kind() !== "block_mapping_pair" && pair.kind() !== "flow_pair") fail(`YAML the model doesn't read: ${pair.text().slice(0, 40)}`);
        const keyNode = pair.field("key");
        const valueNode = pair.field("value");
        const key = keyNode ? yamlValue(keyNode) : null;
        if (typeof key !== "string" && typeof key !== "number" && typeof key !== "boolean") fail("a YAML key that isn't a scalar");
        const name = String(key);
        if (Object.hasOwn(out, name)) fail(`a duplicate key: ${name}`);
        out[name] = valueNode ? yamlValue(valueNode) : null;
      }
      return out;
    }
    case "block_sequence":
    case "flow_sequence":
      return xs.map(yamlValue);
    case "string_scalar":
      return fold(t);
    case "single_quote_scalar":
      return fold(t.slice(1, -1)).replace(/''/g, "'");
    case "double_quote_scalar":
      if (/[\r\n]/.test(t)) fail("a multi-line double-quoted YAML scalar");
      try {
        return JSON.parse(t.replace(/\\\//g, "/").replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1"));
      } catch {
        return fail(`a YAML escape the model doesn't read: ${t}`);
      }
    case "block_scalar":
      return blockScalar(t);
    case "boolean_scalar":
      return t.toLowerCase() === "true";
    case "null_scalar":
      return null;
    case "integer_scalar": {
      const v = /^[-+]?0o[0-7]+$/.test(t) ? parseInt(t.replace("0o", ""), 8) : /^[-+]?0x/.test(t) ? parseInt(t, 16) : Number(t);
      return Number.isFinite(v) ? v : fail(`a YAML number the model doesn't read: ${t}`);
    }
    case "float_scalar": {
      const v = Number(t);
      return Number.isFinite(v) ? v : fail(`a YAML number the model doesn't read: ${t}`);
    }
    default:
      return fail(`YAML the model doesn't read: ${k}`);
  }
}
