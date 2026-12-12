// Which identifiers are Enzyme's: named, default and namespace imports of
// `enzyme`, and `require("enzyme")` whole or destructured. A local that
// shadows one is never Enzyme's.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, same, statementOf, stringValue, unwrap, walk } from "./ast.ts";
import { definitionOf } from "./scope.ts";

export const MODULE = "enzyme";

/** Enzyme 3's named exports. */
export const EXPORTS = new Set(["mount", "shallow", "render", "configure", "ReactWrapper", "ShallowWrapper", "EnzymeAdapter"]);

/** The renderers: `mount` (full DOM), `shallow` (one level), `render` (static HTML through cheerio). */
export const RENDERERS = new Set(["mount", "shallow", "render"]);

/** One binding of `enzyme` in a file. */
export interface Import {
  /** The export: `mount`, `configure`; `default` for a default import, `*` for a namespace import or a whole `require`. */
  name: string;
  /** The local binding: `attach` in `mount as attach`. */
  local: string;
  localNode: SgNode;
  /** The import specifier or destructuring property; the statement's clause for default and namespace bindings. */
  specifierNode: SgNode;
  /** The top-level statement holding it. */
  statementNode: SgNode;
  style: "import" | "require";
  /** `import type` or `{ type X }`. */
  typeOnly: boolean;
}

/** A use of `enzyme` the model can't follow by name: `export ... from "enzyme"`, a dynamic `import()`, a `require()` that isn't a declaration. */
export interface OpaqueBinding {
  node: SgNode;
  statementNode: SgNode;
  kind: "re-export" | "dynamic-import" | "require";
}

/** Whether `require` in `call` is the CommonJS global, not a local. */
function globalRequire(call: SgNode): boolean {
  const fn = call.field("function");
  return fn?.kind() === "identifier" && fn.text() === "require" && !definitionOf(fn);
}

/** Whether `node` is `require("<module>")` of the global `require`. */
export function isRequireOf(node: SgNode | null | undefined, module: string | ((m: string) => boolean)): boolean {
  const call = unwrap(node);
  if (call?.kind() !== "call_expression") return false;
  const args = callArgs(call);
  const value = stringValue(args[0]);
  return args.length === 1 && value !== null && (typeof module === "string" ? value === module : module(value)) && globalRequire(call);
}

/** The bindings an import or require statement makes of `module` (any matching module when it is a test). */
export function bindingsOf(statement: SgNode, module: string | ((m: string) => boolean)): Import[] {
  const matches = (value: string | null) => value !== null && (typeof module === "string" ? value === module : module(value));
  const out: Import[] = [];
  if (statement.kind() === "import_statement") {
    if (!matches(stringValue(statement.field("source")))) return [];
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    for (const part of named(clause)) {
      if (part.kind() === "identifier")
        out.push({ name: "default", local: part.text(), localNode: part, specifierNode: part, statementNode: statement, style: "import", typeOnly: typeStatement });
      else if (part.kind() === "namespace_import") {
        const id = named(part).find((n) => n.kind() === "identifier");
        if (id) out.push({ name: "*", local: id.text(), localNode: id, specifierNode: part, statementNode: statement, style: "import", typeOnly: typeStatement });
      } else if (part.kind() === "named_imports")
        for (const spec of named(part)) {
          const name = spec.field("name");
          const local = spec.field("alias") ?? name;
          if (!name || !local) continue;
          out.push({
            name: stringValue(name) ?? name.text(),
            local: local.text(),
            localNode: local,
            specifierNode: spec,
            statementNode: statement,
            style: "import",
            typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type"),
          });
        }
    }
    return out;
  }
  if (statement.kind() !== "lexical_declaration" && statement.kind() !== "variable_declaration") return [];
  for (const declarator of named(statement).filter((d) => d.kind() === "variable_declarator")) {
    if (!isRequireOf(declarator.field("value"), module)) continue;
    const pattern = declarator.field("name");
    if (pattern?.kind() === "identifier") {
      out.push({ name: "*", local: pattern.text(), localNode: pattern, specifierNode: pattern, statementNode: statement, style: "require", typeOnly: false });
      continue;
    }
    if (pattern?.kind() !== "object_pattern") continue;
    for (const part of named(pattern)) {
      if (part.kind() === "shorthand_property_identifier_pattern")
        out.push({ name: part.text(), local: part.text(), localNode: part, specifierNode: part, statementNode: statement, style: "require", typeOnly: false });
      else if (part.kind() === "pair_pattern") {
        const key = part.field("key");
        const value = part.field("value");
        const name = key?.kind() === "property_identifier" ? key.text() : stringValue(key);
        if (name && value?.kind() === "identifier")
          out.push({ name, local: value.text(), localNode: value, specifierNode: part, statementNode: statement, style: "require", typeOnly: false });
      }
    }
  }
  return out;
}

/** The top-level import and require statements of `enzyme` in `node`'s file. */
export function findImportsIn(node: SgNode): Import[] {
  return named(node.getRoot().root()).flatMap((s) => bindingsOf(s, MODULE));
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  const root = node.getRoot().root();
  for (const statement of named(root))
    if (statement.kind() === "export_statement" && stringValue(statement.field("source")) === MODULE) out.push({ node: statement, statementNode: statement, kind: "re-export" });
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (stringValue(callArgs(call)[0]) !== MODULE) continue;
    const statement = statementOf(call);
    if (fn?.kind() === "import") out.push({ node: call, statementNode: statement, kind: "dynamic-import" });
    else if (isRequireOf(call, MODULE)) {
      const declared =
        bindingsOf(statement, MODULE).length > 0 && named(statement).some((d) => d.kind() === "variable_declarator" && same(unwrap(d.field("value")), call));
      if (!declared) out.push({ node: call, statementNode: statement, kind: "require" });
    }
  }
  return out;
}

/** The Enzyme binding an identifier refers to, or null. */
export function bindingOf(identifier: SgNode | null | undefined, imports: Import[]): Import | null {
  if (!identifier || identifier.kind() !== "identifier") return null;
  const declaration = definitionOf(identifier);
  if (!declaration) return null;
  return imports.find((i) => same(i.localNode, declaration)) ?? null;
}

/**
 * The Enzyme export an expression names: `mount` for a binding of `mount`,
 * `Enzyme.mount` through a default, namespace or whole-require binding.
 * Null for anything else.
 */
export function exportOf(expression: SgNode | null | undefined, imports: Import[]): string | null {
  const node = unwrap(expression);
  if (!node) return null;
  if (node.kind() === "identifier") {
    const binding = bindingOf(node, imports);
    return binding && binding.name !== "*" && binding.name !== "default" ? binding.name : null;
  }
  if (node.kind() === "member_expression" && !node.children().some((c) => c.kind() === "optional_chain")) {
    const binding = bindingOf(unwrap(node.field("object")), imports);
    const prop = node.field("property");
    if (binding && (binding.name === "*" || binding.name === "default") && prop?.kind() === "property_identifier") return prop.text();
  }
  return null;
}

/** Whether a statement holds comments or parse errors anywhere inside it. */
export function hasCommentsOrErrors(node: SgNode): boolean {
  return walk(node).some((n) => n.kind() === "comment" || n.kind() === "ERROR");
}
