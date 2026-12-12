import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

export type Lang = "typescript" | "tsx" | "javascript" | "jsx";

/** An Express export a node refers to. */
export interface ApiRef {
  /** The identifier, member expression or `require("express")` call that names it. */
  node: SgNode;
  /**
   * The export's name: `express` for the module's own function (the default
   * export, `module.exports`), else `Router`, `static`, `json`, `urlencoded`,
   * `raw`, `text`, `query`, `Route`, `application`, `request`, `response`.
   */
  name: string;
}

/** How a local name is bound to a module, by an import or a `require()`. */
export interface Binding {
  module: string;
  /** The imported name: `default` (also a whole `require()`), a named export, or `*` for a namespace import. */
  imported: string;
  /** The local name node. */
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

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

/** The module a `require("m")` call loads, or null when `node` is not one. */
export function requiredModule(node: SgNode | null | undefined): string | null {
  const call = unwrap(node);
  if (!call?.is("call_expression")) return null;
  const callee = call.field("function");
  if (!callee?.is("identifier") || callee.text() !== "require") return null;
  const [arg] = args(call);
  if (!arg || !(arg.is("string") || (arg.is("template_string") && !arg.find({ rule: { kind: "template_substitution" } })))) return null;
  return unquote(arg.text());
}

/**
 * Local name → binding, for every import statement and top-level
 * `require()` declaration in `node`'s file: `const x = require("m")`,
 * `const { a, b: c } = require("m")`, `const R = require("m").Router`.
 */
export function bindingTable(node: SgNode): Map<string, Binding> {
  const table = new Map<string, Binding>();
  const root = node.getRoot();
  for (const [name, { module, imported, localKey }] of bindingKeys(node)) {
    const localNode = root.nodeByKey(localKey);
    if (localNode) table.set(name, { module, imported, localNode });
  }
  return table;
}

type BindingKey = Omit<Binding, "localNode"> & { localKey: string };

const tables = new Map<string, { text: string; table: Map<string, BindingKey> }>();

/** Reuse the binding scan for the same file text, resolving names in the caller's tree. */
function bindingKeys(node: SgNode): Map<string, BindingKey> {
  const root = node.getRoot();
  const program = root.root();
  const text = root.source();
  const file = root.filename();
  const cached = tables.get(file);
  if (cached?.text === text) return cached.table;
  const table = new Map<string, BindingKey>();
  for (const statement of program.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (!source || !clause) continue;
    const module = unquote(source.text());
    for (const child of clause.children()) {
      if (child.is("identifier")) table.set(child.text(), { module, imported: "default", localKey: child.key() });
      else if (child.is("namespace_import")) {
        const id = child.find({ rule: { kind: "identifier" } });
        if (id) table.set(id.text(), { module, imported: "*", localKey: id.key() });
      } else if (child.is("named_imports")) {
        for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
          const name = spec.field("name");
          if (!name) continue;
          const alias = spec.field("alias") ?? name;
          table.set(alias.text(), { module, imported: unquote(name.text()), localKey: alias.key() });
        }
      }
    }
  }
  for (const declarator of program.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = unwrap(declarator.field("value"));
    if (!value) continue;
    if (requiredModule(value)) addRequire(table, declarator, value, "default");
    else if (value.is("member_expression") && requiredModule(value.field("object"))) {
      const property = value.field("property");
      if (property) addRequire(table, declarator, value.field("object"), property.text());
    }
  }
  tables.set(file, { text, table });
  return table;
}

function addRequire(table: Map<string, BindingKey>, declarator: SgNode, call: SgNode | null, imported: string): void {
  const module = requiredModule(call);
  const name = declarator.field("name");
  if (!module || !name) return;
  if (name.is("identifier")) {
    table.set(name.text(), { module, imported, localKey: name.key() });
  } else if (name.is("object_pattern") && imported === "default") {
    for (const prop of name.children()) {
      if (prop.is("shorthand_property_identifier_pattern")) table.set(prop.text(), { module, imported: prop.text(), localKey: prop.key() });
      else if (prop.is("pair_pattern")) {
        const key = prop.field("key");
        const value = prop.field("value");
        if (key && value?.is("identifier")) table.set(value.text(), { module, imported: unquote(key.text()), localKey: value.key() });
      }
    }
  }
}

/**
 * Where `node`'s name is declared, by the analysis, or `undefined` when the
 * analysis has no answer, so callers fall back to the binding table.
 */
export function definitionOf(node: SgNode): SgNode | null | undefined {
  let lookup;
  try {
    lookup = symbols(langOf(node)).definition;
  } catch {
    return undefined;
  }
  let edges;
  try {
    edges = lookup.get(node);
  } catch {
    return undefined;
  }
  if (edges === undefined) return undefined;
  return edges[0]?.node ?? null;
}

function sameNode(a: SgNode, b: SgNode): boolean {
  return a.key() === b.key() || a.contains(b) || b.contains(a);
}

/** The binding `id` refers to when it is imported or required from `module`, null otherwise or when a local declaration shadows it. */
export function bindingOf(id: SgNode): Binding | null {
  const key = bindingKeys(id).get(id.text());
  if (!key) return null;
  const { module, imported, localKey } = key;
  const localNode = id.getRoot().nodeByKey(localKey);
  if (!localNode) return null;
  const entry = { module, imported, localNode };
  const definition = definitionOf(id);
  // A local declaration of the same name shadows the binding here.
  if (definition && definition.getRoot().filename() === id.getRoot().filename() && !sameNode(definition, entry.localNode)) {
    const declarator = [definition, ...definition.ancestors()].find((n) => n.is("variable_declarator") || n.is("import_statement"));
    if (!declarator || !declarator.contains(entry.localNode)) return null;
  }
  return entry;
}

const IDENTIFIER_KINDS = new Set(["identifier", "type_identifier", "shorthand_property_identifier"]);

/**
 * The Express export `node` names: a name bound to `express` (imported or
 * required, aliased or destructured), a member of it (`express.Router`), or
 * `require("express")` itself and members of it. Null for anything else: a
 * local function that happens to be called `express` is not Express.
 */
export function apiOf(node: SgNode | null | undefined, isExpress: (module: string) => boolean): ApiRef | null {
  const target = unwrap(node);
  if (!target) return null;
  const module = requiredModule(target);
  if (module !== null) return isExpress(module) ? { node: target, name: "express" } : null;
  if (IDENTIFIER_KINDS.has(String(target.kind()))) {
    const found = bindingOf(target);
    if (!found || !isExpress(found.module)) return null;
    return { node: target, name: found.imported === "default" || found.imported === "*" ? "express" : found.imported };
  }
  if (target.is("member_expression") || target.is("nested_type_identifier")) {
    const object = target.field("object") ?? target.field("module") ?? target.child(0);
    const property = target.field("property") ?? target.field("name") ?? target.child(target.children().length - 1);
    if (!object || !property) return null;
    const base = apiOf(object, isExpress);
    if (!base || base.name !== "express") return null;
    return { node: target, name: property.text() };
  }
  return null;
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
  return param.field("type")?.children().find((c) => c.isNamed()) ?? null;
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

export const FUNCTION_KINDS = new Set(["arrow_function", "function_expression", "function", "function_declaration", "method_definition", "generator_function", "generator_function_declaration"]);

export function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && FUNCTION_KINDS.has(String(node.kind()));
}
