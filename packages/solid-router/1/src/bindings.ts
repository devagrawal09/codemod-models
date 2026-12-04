import { type SgNode, type SgRoot } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

export type Lang = "typescript" | "tsx" | "javascript" | "jsx";

/** The module this model reads as Solid Router. */
export const ROUTER_MODULES = new Set(["@solidjs/router"]);

/** A Solid Router export a node refers to. */
export interface ApiRef {
  /** The identifier or member expression that names it. */
  node: SgNode;
  /** The export's name: `useParams`, `Route`. */
  name: string;
  /** The module it is imported from: `@solidjs/router`. */
  module: string;
}

interface ImportEntry {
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

/**
 * Where `node`'s name is declared, by the analysis: the import binding for a
 * package import, or the declaration. `undefined` when the analysis has no
 * answer (semantic analysis off), so callers fall back to the import table.
 */
export function definitionOf(node: SgNode): SgNode | null | undefined {
  let lookup;
  try {
    lookup = symbols(langOf(node)).definition;
  } catch {
    return undefined;
  }
  const edges = lookup.get(node);
  if (edges === undefined) return undefined;
  return edges[0]?.node ?? null;
}

/** The import or re-export specifier `node` sits in, read as `{ module, imported }`. */
function specifierAt(node: SgNode): { module: string; imported: string } | null {
  const chain = [node, ...node.ancestors()];
  const statement = chain.find((n) => n.is("import_statement") || n.is("export_statement"));
  const source = statement?.field("source");
  if (!statement || !source) return null;
  const module = unquote(source.text());
  const spec = chain.find((n) => n.is("import_specifier") || n.is("export_specifier"));
  if (spec) return { module, imported: unquote(spec.field("name")?.text() ?? node.text()) };
  if (chain.some((n) => n.is("namespace_import") || n.is("namespace_export"))) {
    return { module, imported: "*" };
  }
  return { module, imported: "default" };
}

function sameNode(a: SgNode, b: SgNode): boolean {
  return a.key() === b.key() || a.contains(b) || b.contains(a);
}

/** The import `id` binds to in Solid Router, with shadowing checked by the analysis when it is on. */
function routerImportOf(id: SgNode): { module: string; imported: string } | null {
  const entry = importTable(id).get(id.text());
  const definition = definitionOf(id);
  if (entry && ROUTER_MODULES.has(entry.module)) {
    // A local declaration of the same name shadows the import here.
    if (definition && !sameNode(definition, entry.localNode)) {
      const found = specifierAt(definition);
      return found && ROUTER_MODULES.has(found.module) ? found : null;
    }
    return { module: entry.module, imported: entry.imported };
  }
  // Imported from a workspace module (a barrel) that re-exports Solid Router.
  if (entry && definition && definition.getRoot().filename() !== id.getRoot().filename()) {
    const found = specifierAt(definition);
    if (found && ROUTER_MODULES.has(found.module)) return found;
  }
  return null;
}

const IDENTIFIER_KINDS = new Set(["identifier", "jsx_identifier", "type_identifier", "shorthand_property_identifier"]);

/**
 * The Solid Router export `node` names: an identifier bound to its import
 * (`useParams`, an alias of it, `Route` in a JSX tag), or a member of a
 * namespace import of it (`R.useParams`, `<R.Route>`). Null for anything else,
 * including a local function that happens to share a Solid Router export's name.
 */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  if (!node) return null;
  if (IDENTIFIER_KINDS.has(String(node.kind()))) {
    const found = routerImportOf(node);
    if (!found || found.imported === "*" || found.imported === "default") return null;
    return { node, name: found.imported, module: found.module };
  }
  if (node.is("member_expression") || node.is("nested_identifier")) {
    const object = node.field("object") ?? node.child(0);
    const property = node.field("property") ?? node.child(node.children().length - 1);
    if (!object || !property || !IDENTIFIER_KINDS.has(String(object.kind()))) return null;
    const found = routerImportOf(object);
    if (!found || found.imported !== "*") return null;
    return { node, name: property.text(), module: found.module };
  }
  return null;
}

/** Whether `node` names Solid Router's `name` (one of `names`). */
export function isApi(node: SgNode | null | undefined, ...names: string[]): boolean {
  const api = apiOf(node);
  return !!api && names.includes(api.name);
}

/**
 * Local names that may stand for one of `names` in `node`'s file: the names
 * themselves and import aliases of them. A cheap filter before `apiOf`.
 */
function candidateNames(node: SgNode, names: readonly string[]): Set<string> {
  const wanted = new Set(names);
  const out = new Set(names);
  for (const [local, entry] of importTable(node)) if (wanted.has(entry.imported)) out.add(local);
  return out;
}

/** Calls in `node`'s subtree whose callee is one of Solid Router's `names`. */
export function findApiCalls(node: SgNode, names: readonly string[]): { node: SgNode; api: ApiRef }[] {
  const wanted = new Set(names);
  const candidates = candidateNames(node, names);
  const out: { node: SgNode; api: ApiRef }[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const tail = callee?.is("member_expression") ? callee.field("property")?.text() : callee?.text();
    if (!tail || !candidates.has(tail)) continue;
    const api = apiOf(callee);
    if (api && wanted.has(api.name)) out.push({ node: call, api });
  }
  return out;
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

/** JSX elements in `node`'s subtree whose tag is one of Solid Router's `names`. */
export function findApiElements(node: SgNode, names: readonly string[]): { node: SgNode; api: ApiRef }[] {
  const wanted = new Set(names);
  const candidates = candidateNames(node, names);
  const out: { node: SgNode; api: ApiRef }[] = [];
  const elements = node.findAll({
    rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] },
  });
  for (const element of elements) {
    const name = tagNameOf(element);
    const tail = name?.text().split(".").pop();
    if (!name || !tail || !candidates.has(tail)) continue;
    const api = apiOf(name);
    if (api && wanted.has(api.name)) out.push({ node: element, api });
  }
  return out;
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

/** The function node passed as an element's only child (`{(item) => ...}`), or null. */
export function childFunctionOf(element: SgNode): SgNode | null {
  if (!element.is("jsx_element")) return null;
  for (const child of element.children()) {
    if (!child.is("jsx_expression")) continue;
    const inner = child.children().find((n) => n.isNamed() && !n.is("comment"));
    if (inner && (inner.is("arrow_function") || inner.is("function_expression"))) return inner;
  }
  return null;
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

/** The `const x = ...` declarator the name at `node` refers to, in any workspace file, or null. */
export function declaratorOf(node: SgNode): SgNode | null {
  const definition = definitionOf(node) ?? node;
  for (const candidate of [definition, ...definition.ancestors()]) {
    if (candidate.is("variable_declarator")) {
      const name = candidate.field("name");
      return name && (name.key() === definition.key() || name.contains(definition)) ? candidate : null;
    }
    if (candidate.is("statement_block") || candidate.is("program")) return null;
  }
  return null;
}
