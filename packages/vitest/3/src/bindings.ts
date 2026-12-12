// Which identifiers are Vitest's: through an import from `vitest`, or as a
// global when the project's config turns `test.globals` on. A local that
// shadows a name (`const it = ...`, a parameter) is never Vitest's.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { callArgs, named, stringValue, topLevel } from "./ast.ts";

export const MODULE = "vitest";

/** Every export of `vitest` the globals mode injects. */
export const GLOBALS = new Set([
  "suite", "describe", "it", "test", "bench", "expect", "assert", "chai", "vi", "vitest", "expectTypeOf", "assertType",
  "beforeAll", "afterAll", "beforeEach", "afterEach", "onTestFailed", "onTestFinished",
]);

/** One named import of `vitest`. */
export interface Import {
  /** The export's name: `vi`, `describe`. */
  name: string;
  /** The local binding: `v` in `vi as v`, else the name. */
  local: string;
  specifierNode: SgNode;
  localNode: SgNode;
  statementNode: SgNode;
  /** `import type { ... }` or `{ type X }`. */
  typeOnly: boolean;
}

/** A Vitest binding the model can't follow by name: a namespace or default import, `require()`, a dynamic `import()`. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "namespace" | "default" | "require" | "dynamic-import";
}

/** The `vitest` import statements of `node`'s file. */
export function importStatements(node: SgNode): SgNode[] {
  return topLevel(node).filter((s) => s.kind() === "import_statement" && stringValue(s.field("source")) === MODULE);
}

export function findImportsIn(node: SgNode): Import[] {
  const out: Import[] = [];
  for (const statement of importStatements(node)) {
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (!name || !local) continue;
      out.push({
        name: name.text(),
        local: local.text(),
        specifierNode: spec,
        localNode: local,
        statementNode: statement,
        typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type"),
      });
    }
  }
  return out;
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  for (const statement of importStatements(node)) {
    if (statement.find({ rule: { kind: "namespace_import" } })) out.push({ node: statement, kind: "namespace" });
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (clause && named(clause).some((c) => c.kind() === "identifier")) out.push({ node: statement, kind: "default" });
  }
  const root = node.getRoot().root();
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const kind = fn?.text() === "require" ? "require" : fn?.kind() === "import" ? "dynamic-import" : null;
    if (kind && stringValue(callArgs(call)[0]) === MODULE) out.push({ node: call, kind });
  }
  return out;
}

/** The declaration an identifier refers to, or null when unresolved. */
export function definitionOf(identifier: SgNode): SgNode | null {
  return symbols("tsx").definition.get(identifier)?.[0]?.node ?? null;
}

/** Does the binding part of a declaration (not its initializer or property keys) bind this name? */
function bindsName(pattern: SgNode | null, name: string): boolean {
  switch (pattern?.kind()) {
    case "identifier":
    case "type_identifier":
    case "shorthand_property_identifier_pattern":
      return pattern.text() === name;
    case "object_pattern":
    case "array_pattern":
    case "rest_pattern":
      return named(pattern).some((part) => bindsName(part, name));
    case "assignment_pattern":
    case "object_assignment_pattern":
      return bindsName(pattern.field("left"), name);
    case "pair_pattern":
      return bindsName(pattern.field("value"), name);
    default:
      return false;
  }
}

function declaresAtTopLevel(node: SgNode, name: string): boolean {
  return topLevel(node).some((statement) => {
    if (statement.kind() === "import_statement") {
      const clause = named(statement).find((c) => c.kind() === "import_clause" || c.kind() === "import_require_clause");
      return named(clause).some((part) => {
        if (part.kind() === "namespace_import") return named(part).some((id) => id.text() === name);
        if (part.kind() === "named_imports") return named(part).some((spec) => (spec.field("alias") ?? spec.field("name"))?.text() === name);
        return part.kind() === "identifier" && part.text() === name;
      });
    }
    const declaration = statement.kind() === "export_statement" ? statement.field("declaration") : statement;
    if (declaration?.kind() === "lexical_declaration" || declaration?.kind() === "variable_declaration") {
      return named(declaration).some((part) => part.kind() === "variable_declarator" && bindsName(part.field("name"), name));
    }
    return declaration?.field("name")?.text() === name;
  });
}

/**
 * The `vitest` export an identifier refers to (`describe`, `vi`), following
 * aliases; a global when `globals` is on and nothing in the file declares
 * the name. Null for anything else.
 */
export function exportOf(identifier: SgNode | null | undefined, globals: boolean): string | null {
  if (!identifier || (identifier.kind() !== "identifier" && identifier.kind() !== "type_identifier")) return null;
  const declaration = definitionOf(identifier);
  if (!declaration) {
    const name = identifier.text();
    return globals && GLOBALS.has(name) && !declaresAtTopLevel(identifier, name) ? name : null;
  }
  const spec = declaration.kind() === "import_specifier" ? declaration : declaration.ancestors().find((a) => a.kind() === "import_specifier");
  if (!spec) return null;
  const statement = spec.ancestors().find((a) => a.kind() === "import_statement");
  if (stringValue(statement?.field("source")) !== MODULE) return null;
  return spec.field("name")?.text() ?? null;
}
