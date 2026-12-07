// Syntax helpers the migration needs, version-free.
import { type SgNode, type SgRoot } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

export type Lang = "typescript" | "tsx" | "javascript" | "jsx";

export interface ImportEntry {
  module: string;
  /** The imported name, `default`, or `*` for a namespace. */
  imported: string;
  /** The local name node in the import statement. */
  localNode: SgNode;
}

export function langOf(node: SgNode): Lang {
  const name = node.getRoot().filename();
  if (/\.tsx$/.test(name)) return "tsx";
  if (/\.(mts|cts|ts)$/.test(name)) return "typescript";
  if (/\.jsx$/.test(name)) return "jsx";
  return "javascript";
}

export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename?.() ?? node.getRoot().filename();
}

export function where(node: SgNode): string {
  const { start } = node.range();
  return `${fileOf(node)}:${start.line + 1}:${start.column + 1}`;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

const tables = new WeakMap<SgRoot, Map<string, ImportEntry>>();

/** Local name → import, for every import statement in `node`'s file. */
export function importTable(node: SgNode): Map<string, ImportEntry> {
  const root = node.getRoot();
  const cached = tables.get(root);
  if (cached) return cached;
  const table = new Map<string, ImportEntry>();
  for (const statement of root.root().findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (!source) continue;
    const module = unquote(source.text());
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (!clause) continue;
    for (const child of clause.children()) {
      if (child.is("identifier")) {
        table.set(child.text(), { module, imported: "default", localNode: child });
      } else if (child.is("namespace_import")) {
        const id = child.find({ rule: { kind: "identifier" } });
        if (id) table.set(id.text(), { module, imported: "*", localNode: id });
      } else if (child.is("named_imports")) {
        for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
          const name = spec.field("name");
          if (!name) continue;
          const alias = spec.field("alias") ?? name;
          table.set(alias.text(), { module, imported: unquote(name.text()), localNode: alias });
        }
      }
    }
  }
  tables.set(root, table);
  return table;
}

export function isFunction(n: SgNode | null | undefined): boolean {
  return !!n && (n.is("arrow_function") || n.is("function_expression"));
}

/** Throw an error that names `node`'s file, line and column. */
export function fail(node: SgNode, why: string): never {
  throw new Error(`${where(node)}: ${why}`);
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

/** The JSX tag name node of an element (opening tag's name for a full element). */
export function tagNameOf(element: SgNode): SgNode | null {
  if (element.is("jsx_self_closing_element")) return element.field("name");
  if (element.is("jsx_element")) return element.field("open_tag")?.field("name") ?? null;
  return null;
}

/** An element's attributes by name (`use:tooltip` keeps its namespace), each the attribute node. */
export function attributesOf(element: SgNode): Map<string, SgNode> {
  const tag = element.is("jsx_element") ? element.field("open_tag") : element;
  const out = new Map<string, SgNode>();
  for (const attr of tag?.children() ?? []) {
    if (!attr.is("jsx_attribute")) continue;
    const name = attr.child(0);
    if (name) out.set(name.text(), attr);
  }
  return out;
}

/** An attribute's value: the expression inside `{}`, the string, or null for a bare attribute. */
export function attributeValue(attr: SgNode): SgNode | null {
  const value = attr.children().slice(1).find((n) => n.isNamed());
  if (!value) return null;
  if (value.is("jsx_expression")) return value.children().find((n) => n.isNamed() && !n.is("comment")) ?? null;
  return value;
}

/** A function's parameter nodes (patterns), in order. */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  const params = fn.field("parameters");
  if (!params) return [];
  return params.children().filter((n) => n.isNamed() && !n.is("comment")).map((p) => {
    // required_parameter / optional_parameter (TS) wrap the pattern.
    if (p.is("required_parameter") || p.is("optional_parameter")) return p.field("pattern") ?? p;
    return p;
  });
}

/** Uses of the name declared at `nameNode`, by the analysis, without the declaration itself. */
export function usesOf(nameNode: SgNode): SgNode[] {
  // `get` is undefined when nothing references the name.
  const refs = symbols(langOf(nameNode)).references.get(nameNode) ?? [];
  return refs.map((edge) => edge.node).filter((n) => n.key() !== nameNode.key());
}
