import { ensureImport, remove, replace } from "codemod/ast-edit";
import type { Edit, SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";

/** What one migrate helper did: the edits, the packages the new code imports, and what it left for a person (`file:line message`). */
export interface Migration {
  changes: CommitChange[];
  /** Packages the migrated code imports that the file's package may not declare yet (`@orpc/openapi`). */
  packages: string[];
  manual: string[];
}

export const empty = (): Migration => ({ changes: [], packages: [], manual: [] });

export function merge(...parts: Migration[]): Migration {
  return {
    changes: dedupe(parts.flatMap((p) => p.changes)),
    packages: [...new Set(parts.flatMap((p) => p.packages))].sort(),
    manual: parts.flatMap((p) => p.manual),
  };
}

/** `file:line` of a node. */
export function where(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

export const note = (node: SgNode, message: string): string => `${where(node)}: ${message}`;

export function unquote(text: string): string {
  return text.slice(1, -1);
}

/** Strips `( )`, `as T`, `satisfies T` and `!` around an expression. */
export function unwrap(node: SgNode): SgNode {
  let current = node;
  for (;;) {
    const kind = current.kind();
    if (kind !== "parenthesized_expression" && kind !== "as_expression" && kind !== "satisfies_expression" && kind !== "non_null_expression") return current;
    const inner = current.children().find((c) => c.isNamed() && c.kind() !== "comment");
    if (!inner) return current;
    current = inner;
  }
}

export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return unquote(node.text());
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return unquote(node.text());
  return null;
}

export interface Property {
  key: string;
  node: SgNode;
  value: SgNode;
}

/** The properties of an object literal with a static key, in order. */
export function propertiesOf(object: SgNode | null | undefined): Property[] {
  if (!object || object.kind() !== "object") return [];
  const out: Property[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const key = child.field("key");
      const value = child.field("value");
      if (!key || !value || key.kind() === "computed_property_name") continue;
      out.push({ key: key.kind() === "string" ? unquote(key.text()) : key.text(), node: child, value });
    } else if (child.kind() === "shorthand_property_identifier" || child.kind() === "method_definition") {
      const name = child.kind() === "method_definition" ? child.field("name")?.text() : child.text();
      if (name) out.push({ key: name, node: child, value: child });
    }
  }
  return out;
}

export const propertyNamed = (object: SgNode | null | undefined, key: string): Property | null =>
  propertiesOf(object).find((p) => p.key === key) ?? null;

export function argumentsOf(call: SgNode): SgNode[] {
  return call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

/** The object literal passed at `index`, unwrapped, or null. */
export function objectArgument(call: SgNode, index: number): SgNode | null {
  const arg = argumentsOf(call)[index];
  const object = arg ? unwrap(arg) : null;
  return object?.kind() === "object" ? object : null;
}

/** Text replacing bytes `start` to `end` of `node`'s file. The edit is made on `node` so it carries the node's file. */
export function replaceRange(node: SgNode, start: number, end: number, text: string): Edit {
  const edit = node.replace(node.text()) as { startPos: number; endPos: number; insertedText: string };
  edit.startPos = start;
  edit.endPos = end;
  edit.insertedText = text;
  return edit;
}

/** Text inserted at byte `index` of `node`'s file, as an edit that doesn't cover `node`. */
export const insertAt = (node: SgNode, index: number, text: string): Edit => replaceRange(node, index, index, text);

function indentOf(node: SgNode): string {
  return " ".repeat(node.range().start.column);
}

/** Adds `key: value` (code) to an object literal: after its last property, on its own line in a multiline object. */
export function addProperty(object: SgNode, property: string): CommitChange {
  const last = object.children().filter((c) => c.isNamed() && c.kind() !== "comment").at(-1);
  if (!last) return replace(object, `{ ${property} }`);
  if (!object.text().includes("\n")) return insertAt(last, last.range().end.index, `, ${property}`);
  const indent = indentOf(last);
  const text = property.replaceAll("\n", `\n${indent}`);
  const comma = last.next();
  if (comma?.text() === ",") return insertAt(comma, comma.range().end.index, `\n${indent}${text},`);
  return insertAt(last, last.range().end.index, `,\n${indent}${text}`);
}

/** Adds `key: value` (code) before property `before` of the same object. */
export function addPropertyBefore(before: SgNode, property: string): CommitChange {
  const object = before.parent()!;
  if (!object.text().includes("\n")) return insertAt(before, before.range().start.index, `${property}, `);
  const indent = indentOf(before);
  return insertAt(before, before.range().start.index, `${property.replaceAll("\n", `\n${indent}`)},\n${indent}`);
}

/** Renames a property's key, keeping its value (`{ fetch }` becomes `{ key: fetch }`). */
export function renameKey(property: Property, to: string): CommitChange {
  if (property.node.kind() === "shorthand_property_identifier") return replace(property.node, `${to}: ${property.key}`);
  if (property.node.kind() === "method_definition") return replace(property.node.field("name")!, to);
  return replace(property.node.field("key")!, to);
}

export const removeProperty = (property: Property): CommitChange => remove(property.node);

/**
 * Removes one import specifier and the separator after it (or before it, for
 * the last one), keeping the rest of the import.
 */
export function removeSpecifier(specifier: SgNode): CommitChange {
  const siblings = (specifier.parent()?.children() ?? []).filter((c) => c.kind() === "import_specifier");
  const index = siblings.findIndex((s) => s.equals(specifier));
  const next = siblings[index + 1];
  if (next) return replaceRange(specifier, specifier.range().start.index, next.range().start.index, "");
  const previous = siblings[index - 1];
  if (previous) return replaceRange(specifier, previous.range().end.index, specifier.range().end.index, "");
  return remove(specifier);
}

/** The local name of an import specifier. */
export const localName = (specifier: SgNode): string => (specifier.field("alias") ?? specifier.field("name"))!.text();

const FUNCTIONS: ReadonlySet<string> = new Set(["arrow_function", "function_expression", "function", "function_declaration"]);
export const isFunction = (node: SgNode | null | undefined): boolean => !!node && FUNCTIONS.has(String(unwrap(node).kind()));

/** Adds a side-effect import (`import "x";`) after the file's imports, once. */
/**
 * `ensureImport` written in the file's semicolon style: it adds `;` to a new
 * import even where the file's imports have none.
 */
export function addImport(node: SgNode, request: { from: string; name: string }): { name: string; edit: Edit | null } {
  const { name, edit } = ensureImport(node, request);
  const first = node.getRoot().root().find({ rule: { kind: "import_statement" } });
  if (!edit || !first || first.text().trimEnd().endsWith(";") || !/(^|\n)\s*import /.test(edit.insertedText)) return { name, edit };
  return { name, edit: replaceRange(node, edit.startPos, edit.endPos, edit.insertedText.replace(/;(\r?\n|$)/g, "$1")) };
}

export function sideEffectImport(root: SgNode, module: string): CommitChange | null {
  const imports = root.getRoot().root().findAll({ rule: { kind: "import_statement" } });
  if (imports.some((i) => stringValue(i.field("source")) === module)) return null;
  const quote = imports[0]?.field("source")?.text()[0] ?? '"';
  const semi = imports[0] && !imports[0].text().trimEnd().endsWith(";") ? "" : ";";
  const line = `import ${quote}${module}${quote}${semi}`;
  const last = imports.at(-1);
  if (last) return insertAt(last, last.range().end.index, `\n${line}`);
  const first = root.getRoot().root();
  return insertAt(first, 0, `${line}\n`);
}

function dedupe(edits: CommitChange[]): CommitChange[] {
  const seen = new Set<string>();
  return edits.filter((edit) => {
    const key = JSON.stringify(edit);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
