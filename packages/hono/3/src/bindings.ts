import { type SgNode, type SgRoot } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

export type Lang = "typescript" | "tsx" | "javascript" | "jsx";

/** Whether `module` is Hono: `hono` or one of its entry points (`hono/cors`, `hono/client`). */
export function isHonoModule(module: string): boolean {
  return module === "hono" || module.startsWith("hono/");
}

/** A Hono export a node refers to. */
export interface ApiRef {
  /** The identifier or member expression that names it. */
  node: SgNode;
  /** The export's name: `Hono`, `cors`, `hc`. */
  name: string;
  /** The module it is imported from: `hono`, `hono/cors`. */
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
 * Where `node`'s name is declared, by the analysis: the declaration (in any
 * workspace file), or the import binding for a package import. `undefined`
 * when the analysis has no answer, so callers fall back to the import table.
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
export function specifierAt(node: SgNode): { module: string; imported: string } | null {
  const chain = [node, ...node.ancestors()];
  const statement = chain.find((n) => n.is("import_statement") || n.is("export_statement"));
  const source = statement?.field("source");
  if (!statement || !source) return null;
  const module = unquote(source.text());
  const spec = chain.find((n) => n.is("import_specifier") || n.is("export_specifier"));
  if (spec) return { module, imported: unquote(spec.field("name")?.text() ?? node.text()) };
  if (chain.some((n) => n.is("namespace_import") || n.is("namespace_export"))) return { module, imported: "*" };
  return { module, imported: "default" };
}

function sameNode(a: SgNode, b: SgNode): boolean {
  return a.key() === b.key() || a.contains(b) || b.contains(a);
}

/** The Hono import `id` binds to, with shadowing checked by the analysis when it is on. */
function honoImportOf(id: SgNode): { module: string; imported: string } | null {
  const entry = importTable(id).get(id.text());
  const definition = definitionOf(id);
  if (entry && isHonoModule(entry.module)) {
    // A local declaration of the same name shadows the import here.
    if (definition && !sameNode(definition, entry.localNode)) {
      const found = specifierAt(definition);
      return found && isHonoModule(found.module) ? found : null;
    }
    return { module: entry.module, imported: entry.imported };
  }
  // Imported from a workspace module (a barrel) that re-exports Hono.
  if (entry && definition && definition.getRoot().filename() !== id.getRoot().filename()) {
    const found = specifierAt(definition);
    if (found && isHonoModule(found.module)) return found;
  }
  return null;
}

const IDENTIFIER_KINDS = new Set(["identifier", "type_identifier", "shorthand_property_identifier"]);

/**
 * The Hono export `node` names: an identifier bound to its named import
 * (`Hono`, an alias of it), or a member of a namespace import of it
 * (`H.Hono`). Null for anything else: Hono has no default exports, and a
 * local class that happens to be called `Hono` is not Hono's.
 */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  if (!node) return null;
  if (IDENTIFIER_KINDS.has(String(node.kind()))) {
    const found = honoImportOf(node);
    if (!found || found.imported === "*" || found.imported === "default") return null;
    return { node, name: found.imported, module: found.module };
  }
  if (node.is("member_expression") || node.is("nested_type_identifier")) {
    const object = node.field("object") ?? node.field("module") ?? node.child(0);
    const property = node.field("property") ?? node.field("name") ?? node.child(node.children().length - 1);
    if (!object || !property || !IDENTIFIER_KINDS.has(String(object.kind()))) return null;
    const found = honoImportOf(object);
    if (!found || found.imported !== "*") return null;
    return { node, name: property.text(), module: found.module };
  }
  return null;
}

/** Whether `node` names one of Hono's `names`. */
export function isApi(node: SgNode | null | undefined, ...names: string[]): boolean {
  const api = apiOf(node);
  return !!api && names.includes(api.name);
}

/** Local names that may stand for one of `names` in `node`'s file: the names and their import aliases. */
function candidateNames(node: SgNode, names: readonly string[]): Set<string> {
  const wanted = new Set(names);
  const out = new Set(names);
  for (const [local, entry] of importTable(node)) if (wanted.has(entry.imported)) out.add(local);
  return out;
}

/** Calls (and `new` expressions) in `node`'s subtree whose callee is one of Hono's `names`. */
export function findApiCalls(node: SgNode, names: readonly string[]): { node: SgNode; api: ApiRef }[] {
  const wanted = new Set(names);
  const candidates = candidateNames(node, names);
  const out: { node: SgNode; api: ApiRef }[] = [];
  for (const call of node.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
    const callee = call.field("function") ?? call.field("constructor");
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

/** A function's parameter nodes (patterns), in order. */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  const params = fn.field("parameters");
  if (!params) return [];
  return params
    .children()
    .filter((n) => n.isNamed() && !n.is("comment"))
    .map((p) => (p.is("required_parameter") || p.is("optional_parameter") ? (p.field("pattern") ?? p) : p));
}

/** A function parameter's type annotation's type node, or null. */
export function paramTypeOf(pattern: SgNode): SgNode | null {
  const param = pattern.is("required_parameter") || pattern.is("optional_parameter") ? pattern : pattern.parent();
  if (!param || !(param.is("required_parameter") || param.is("optional_parameter"))) return null;
  return param.field("type")?.child(1) ?? param.field("type")?.children().find((c) => c.isNamed()) ?? null;
}

/** Uses of the name declared at `nameNode`, by the analysis, without the declaration itself. */
export function usesOf(nameNode: SgNode): SgNode[] {
  let refs;
  try {
    refs = symbols(langOf(nameNode)).references.get(nameNode) ?? [];
  } catch {
    return [];
  }
  return refs.map((edge) => edge.node).filter((n) => n.key() !== nameNode.key());
}

/** `node` without wrapping parentheses, `as`, `satisfies` and `!`. */
export function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (
    current &&
    (current.is("parenthesized_expression") || current.is("as_expression") || current.is("satisfies_expression") || current.is("non_null_expression"))
  ) {
    current = current.children().find((c) => c.isNamed() && !c.is("comment")) ?? null;
  }
  return current;
}

export const FUNCTION_KINDS = new Set(["arrow_function", "function_expression", "function", "function_declaration", "method_definition"]);

/** Whether `node` is a function. */
export function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && FUNCTION_KINDS.has(String(node.kind()));
}

/**
 * What a name at `node` stands for: the value of the `const` it is declared
 * with, a function declaration, or the value of an `export default`, in any
 * workspace file. Null when it is a parameter, a `let` that is reassigned, or
 * the analysis can't tell.
 */
export function valueOf(node: SgNode): SgNode | null {
  if (!node.is("identifier")) return null;
  const definition = definitionOf(node);
  if (!definition) return null;
  for (const candidate of [definition, ...definition.ancestors()]) {
    if (candidate.is("variable_declarator")) {
      const name = candidate.field("name");
      if (!name?.is("identifier")) return null;
      return unwrap(candidate.field("value"));
    }
    if (candidate.is("function_declaration")) return candidate;
    if (candidate.is("export_statement")) {
      const value = candidate.field("value");
      if (value) return unwrap(value);
      const declaration = candidate.field("declaration");
      if (declaration?.is("function_declaration")) return declaration;
      return null;
    }
    if (candidate.is("statement_block") || candidate.is("program") || candidate.is("formal_parameters")) return null;
  }
  return null;
}

/** The parameter pattern a name at `node` refers to, when it is one; null otherwise. */
export function parameterOf(node: SgNode): SgNode | null {
  if (!node.is("identifier")) return null;
  const definition = definitionOf(node);
  if (!definition) return null;
  if (definition.is("required_parameter") || definition.is("optional_parameter")) return definition.field("pattern") ?? definition;
  for (const candidate of [definition, ...definition.ancestors()]) {
    if (candidate.is("formal_parameters")) return definition;
    if (candidate.is("variable_declarator") || candidate.is("statement_block") || candidate.is("program")) return null;
    if (isFunction(candidate) && candidate.field("parameter")?.key() === definition.key()) return definition;
  }
  return null;
}

/** A string a node always is: a string literal, a template with no substitutions, or a `const` bound to one. */
export function stringOf(node: SgNode | null | undefined, depth = 0): string | null {
  const value = unwrap(node);
  if (!value || depth > 4) return null;
  if (value.is("string")) return unquote(value.text());
  if (value.is("template_string")) {
    if (value.find({ rule: { kind: "template_substitution" } })) return null;
    return unquote(value.text());
  }
  if (value.is("identifier")) return stringOf(valueOf(value), depth + 1);
  return null;
}

/** Hono's `mergePath`: join route path pieces the way Hono does when it registers a route. */
export function mergePath(...parts: string[]): string {
  const [base, sub, ...rest] = parts;
  if (sub === undefined) return base;
  const tail = rest.length ? mergePath(sub, ...rest) : sub;
  const lead = base?.[0] === "/" ? "" : "/";
  if (tail === "/") return `${lead}${base}`;
  return `${lead}${base}${base?.at(-1) === "/" ? "" : "/"}${tail?.[0] === "/" ? tail.slice(1) : tail}`;
}

/**
 * The top-level declaration named `name` that the module `program` exports
 * (`export type X = ...`, `type X = ...; export { X }`), following
 * `export { X } from "./y"` re-exports. Null when it can't tell.
 */
export function exportedDeclaration(program: SgNode, name: string, depth = 0): SgNode | null {
  if (depth > 6) return null;
  for (const statement of program.children()) {
    const declaration = statement.is("export_statement") ? statement.field("declaration") : statement;
    if (declaration && declaration.field("name")?.text() === name && !declaration.is("export_statement")) return declaration;
    if (!statement.is("export_statement")) continue;
    const source = statement.field("source");
    for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
      const exported = (spec.field("alias") ?? spec.field("name"))?.text();
      if (exported !== name) continue;
      const local = spec.field("name")!.text();
      if (!source) return exportedDeclaration(program, local, depth + 1);
      const target = moduleOf(program, unquote(source.text()));
      return target ? exportedDeclaration(target, local, depth + 1) : null;
    }
  }
  return null;
}

/** The program node of the module `specifier` names from `program`'s file, or null. */
export function moduleOf(program: SgNode, specifier: string): SgNode | null {
  try {
    const edges = symbols(langOf(program)).imports.get(program) ?? [];
    return edges.find((e) => e.specifier === specifier)?.node ?? null;
  } catch {
    return null;
  }
}

/** The declaration a name imported at `binding` (an import specifier or clause) refers to in its module, or null. */
export function importedDeclaration(binding: SgNode): SgNode | null {
  const spec = specifierAt(binding);
  if (!spec || spec.imported === "*" || spec.imported === "default") return null;
  const target = moduleOf(binding.getRoot().root(), spec.module);
  return target ? exportedDeclaration(target, spec.imported) : null;
}
