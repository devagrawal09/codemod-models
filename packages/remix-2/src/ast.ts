// Small syntax helpers over tree-sitter's JavaScript/TypeScript grammars.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

export const SOURCE_GLOB = "**/*.{tsx,ts,jsx,js,mjs,cjs,mts,cts}";

const roots = new Map<string, SgNode>();

/**
 * The root of a target file, parsed once per worker. Workers are fresh for
 * every step, and the target doesn't change during a step, so the cache never
 * outlives what it read.
 */
export function rootOf(path: string): SgNode {
  let root = roots.get(path);
  if (!root) {
    root = parse({ text: files.read(path), path }, { language: languageOf(path) }).root();
    roots.set(path, root);
  }
  return root;
}

export function languageOf(path: string): string {
  if (/\.(tsx|jsx|js|mjs|cjs)$/.test(path)) return "tsx";
  return "typescript";
}

/** The target-relative path of the file `node` is in. */
export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/");
}

/** `app/routes/users.tsx:12`: where a node is, for error messages. */
export function where(node: SgNode): string {
  return `${fileOf(node)}:${node.range().start.line + 1}`;
}

/** A string literal's value, or null for anything else (a template with substitutions included). */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return node.text().slice(1, -1);
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } }))
    return node.text().slice(1, -1);
  return null;
}

/** Characters marking a substitution's place in a URL: `\0` + its index + `\u0001`. */
export function hole(i: number): string {
  return `\u0000${i}\u0001`;
}

/**
 * A URL-valued expression as text with holes for what is not known
 * statically, and the substitutions' source text by hole index.
 * Null when the expression isn't a string or template.
 */
export function urlText(node: SgNode | null | undefined): { text: string; parts: string[] } | null {
  if (!node) return null;
  if (node.kind() === "string") return { text: node.text().slice(1, -1), parts: [] };
  if (node.kind() !== "template_string") return null;
  const parts: string[] = [];
  let text = "";
  for (const child of node.children()) {
    if (child.kind() === "template_substitution") {
      const expr = child.children().find((c) => c.isNamed());
      text += hole(parts.length);
      parts.push(expr?.text() ?? "");
    } else if (child.kind() === "string_fragment" || child.kind() === "escape_sequence")
      text += child.text();
  }
  return { text, parts };
}

/** Rebuild a string or template literal in `like`'s style from text with holes. */
export function urlLiteral(like: SgNode, text: string, parts: string[]): string {
  if (parts.length === 0 && like.kind() === "string") {
    const quote = like.text()[0];
    return quote + text.split(quote).join(`\\${quote}`) + quote;
  }
  const body = text
    .replace(/[`\\]|\$\{/g, (m) => `\\${m}`)
    .replace(/\u0000(\d+)\u0001/g, (_m, i) => `\${${parts[Number(i)]}}`);
  return "`" + body + "`";
}

/** The `name` attribute of a JSX element (opening or self-closing), or null. */
export function jsxAttribute(element: SgNode, name: string): SgNode | null {
  const tag = openingTag(element);
  if (!tag) return null;
  for (const attr of tag.children()) {
    if (attr.kind() !== "jsx_attribute") continue;
    const key = attr.child(0);
    if (key?.text() === name) return attr;
  }
  return null;
}

/** An attribute's value: the string, or the expression inside `{...}`; null for a bare attribute. */
export function attributeValue(attr: SgNode | null): SgNode | null {
  if (!attr) return null;
  const value = attr.children().filter((c) => c.isNamed())[1] ?? null;
  if (value?.kind() === "jsx_expression") return value.children().find((c) => c.isNamed()) ?? null;
  return value;
}

export function openingTag(element: SgNode): SgNode | null {
  if (element.kind() === "jsx_self_closing_element") return element;
  if (element.kind() === "jsx_element") return element.field("open_tag");
  return null;
}

/** The JSX elements directly inside `element`. */
export function jsxChildren(element: SgNode): SgNode[] {
  if (element.kind() !== "jsx_element") return [];
  return element
    .children()
    .filter((c) => c.kind() === "jsx_element" || c.kind() === "jsx_self_closing_element");
}

/** An object literal's property by key: the pair's value, a shorthand identifier, or a method. */
export function property(object: SgNode, name: string): SgNode | null {
  for (const prop of object.children()) {
    if (prop.kind() === "pair") {
      const key = prop.field("key");
      if (key && (key.text() === name || stringValue(key) === name)) return prop.field("value");
    } else if (prop.kind() === "shorthand_property_identifier" && prop.text() === name) return prop;
    else if (prop.kind() === "method_definition" && prop.field("name")?.text() === name) return prop;
  }
  return null;
}

/** The pair (or shorthand, or method) node of a property, for removing or replacing it whole. */
export function propertyEntry(object: SgNode, name: string): SgNode | null {
  const value = property(object, name);
  if (!value) return null;
  return value.kind() === "shorthand_property_identifier" || value.kind() === "method_definition"
    ? value
    : value.parent();
}

/** What a module exports under `name`: the function or value node, or null. */
export function exportOf(root: SgNode, name: string): SgNode | null {
  for (const statement of root.children()) {
    if (statement.kind() !== "export_statement") continue;
    if (name === "default") {
      if (!statement.children().some((c) => c.text() === "default")) continue;
      const value = statement.field("declaration") ?? statement.field("value");
      if (value) return value;
      continue;
    }
    const declaration = statement.field("declaration");
    if (!declaration) {
      const clause = statement.find({ rule: { kind: "export_clause" } });
      if (!clause || statement.field("source")) continue;
      for (const spec of clause.findAll({ rule: { kind: "export_specifier" } })) {
        const exported = spec.field("alias") ?? spec.field("name");
        if (exported?.text() === name) return localValue(root, spec.field("name")!.text());
      }
      continue;
    }
    if (declaration.field("name")?.text() === name) return declaration;
    for (const declarator of declaration.findAll({ rule: { kind: "variable_declarator" } })) {
      if (declarator.field("name")?.text() === name) return declarator.field("value") ?? declarator;
    }
  }
  return null;
}

function localValue(root: SgNode, name: string): SgNode | null {
  for (const statement of root.children()) {
    const declaration = statement.kind() === "export_statement" ? statement.field("declaration") : statement;
    if (!declaration) continue;
    if (declaration.field("name")?.text() === name) return declaration;
    for (const declarator of declaration.findAll({ rule: { kind: "variable_declarator" } }))
      if (declarator.field("name")?.text() === name) return declarator.field("value") ?? declarator;
  }
  return null;
}

/** The function node of a function-valued expression (arrow, function, method), unwrapping `satisfies`/`as`. */
export function asFunction(node: SgNode | null): SgNode | null {
  let current = unwrap(node);
  if (!current) return null;
  if (current.kind() === "variable_declarator") current = unwrap(current.field("value"));
  if (!current) return null;
  return /^(arrow_function|function_expression|function_declaration|generator_function_declaration|method_definition|function)$/.test(
    String(current.kind()),
  )
    ? current
    : null;
}

/** An expression without `satisfies T`, `as T`, `!`, parentheses or `await`. */
export function unwrap(node: SgNode | null): SgNode | null {
  let current = node;
  while (current) {
    const kind = current.kind();
    if (
      kind === "satisfies_expression" ||
      kind === "as_expression" ||
      kind === "non_null_expression" ||
      kind === "parenthesized_expression" ||
      kind === "await_expression"
    )
      current = current.children().find((c) => c.isNamed()) ?? null;
    else return current;
  }
  return null;
}

/** The first parameter's binding of a function: an identifier or an object pattern. */
export function firstParam(fn: SgNode): SgNode | null {
  const single = fn.field("parameter");
  if (single) return single;
  const params = fn.field("parameters");
  const first = params?.children().find((c) => c.isNamed()) ?? null;
  if (!first) return null;
  if (first.kind() === "required_parameter" || first.kind() === "optional_parameter")
    return first.field("pattern");
  return first;
}
