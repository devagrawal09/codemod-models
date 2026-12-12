// What an identifier refers to in its file. jssg's semantic analysis first;
// when it can't parse the file (JSX in a .js file), a syntactic walk up the
// scopes: parameters, block and program declarations, imports, loop and
// catch bindings.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { fileOf, FUNCTION_KINDS, named, same } from "./ast.ts";

const unparsable = new Set<string>();

/** The identifiers a binding pattern declares: `a`, `{ a, b: c }`, `[d, ...e]`, `f = 1`. */
export function patternNames(pattern: SgNode | null | undefined): SgNode[] {
  if (!pattern) return [];
  switch (pattern.kind()) {
    case "identifier":
    case "shorthand_property_identifier_pattern":
      return [pattern];
    case "object_pattern":
    case "array_pattern":
    case "rest_pattern":
      return named(pattern).flatMap(patternNames);
    case "pair_pattern":
      return patternNames(pattern.field("value"));
    case "assignment_pattern":
    case "object_assignment_pattern":
      return patternNames(pattern.field("left"));
    case "required_parameter":
    case "optional_parameter":
      return patternNames(pattern.field("pattern"));
    default:
      return [];
  }
}

/** The identifiers a statement declares in the scope it sits in. */
export function declaredBy(statement: SgNode): SgNode[] {
  switch (statement.kind()) {
    case "lexical_declaration":
    case "variable_declaration":
      return named(statement).filter((d) => d.kind() === "variable_declarator").flatMap((d) => patternNames(d.field("name")));
    case "function_declaration":
    case "generator_function_declaration":
    case "class_declaration":
    case "abstract_class_declaration":
    case "enum_declaration":
      return statement.field("name") ? [statement.field("name")!] : [];
    case "export_statement":
      return statement.field("declaration") ? declaredBy(statement.field("declaration")!) : [];
    case "import_statement": {
      const out: SgNode[] = [];
      const clause = named(statement).find((c) => c.kind() === "import_clause");
      for (const part of named(clause)) {
        if (part.kind() === "identifier") out.push(part);
        else if (part.kind() === "namespace_import") out.push(...named(part).filter((n) => n.kind() === "identifier"));
        else if (part.kind() === "named_imports")
          for (const spec of named(part)) {
            const local = spec.field("alias") ?? spec.field("name");
            if (local) out.push(local);
          }
      }
      return out;
    }
    default:
      return [];
  }
}

function declaredIn(scope: SgNode, name: string): SgNode | null {
  const kind = scope.kind();
  let candidates: SgNode[] = [];
  if (kind === "program" || kind === "statement_block" || kind === "switch_case" || kind === "switch_default" || kind === "class_static_block")
    candidates = named(scope).flatMap(declaredBy);
  else if (FUNCTION_KINDS.has(kind)) {
    candidates = scope.field("parameter") ? patternNames(scope.field("parameter")) : named(scope.field("parameters")).flatMap(patternNames);
    if (kind !== "arrow_function" && kind !== "method_definition" && scope.field("name")) candidates.push(scope.field("name")!);
  } else if (kind === "for_statement") candidates = scope.field("initializer") ? declaredBy(scope.field("initializer")!) : [];
  else if (kind === "for_in_statement") candidates = scope.field("kind") ? patternNames(scope.field("left")) : [];
  else if (kind === "catch_clause") candidates = patternNames(scope.field("parameter"));
  return candidates.find((c) => c.text() === name) ?? null;
}

function syntacticDefinition(identifier: SgNode): SgNode | null {
  const name = identifier.text();
  for (let scope = identifier.parent(); scope; scope = scope.parent()) {
    const found = declaredIn(scope, name);
    if (found) return found;
  }
  return null;
}

/** The identifier a declaration node binds: the local of an import specifier or clause, else the node. */
function bindingIdentifier(declaration: SgNode, name: string): SgNode {
  const kind = declaration.kind();
  if (kind === "import_specifier") return declaration.field("alias") ?? declaration.field("name") ?? declaration;
  if (kind === "variable_declarator" || kind === "required_parameter" || kind === "optional_parameter")
    return patternNames(declaration.field(kind === "variable_declarator" ? "name" : "pattern")).find((n) => n.text() === name) ?? declaration;
  if (kind === "function_declaration" || kind === "class_declaration" || kind === "generator_function_declaration") return declaration.field("name") ?? declaration;
  if (kind === "import_clause" || kind === "namespace_import")
    return declaration.findAll({ rule: { kind: "identifier" } }).find((i) => i.text() === name && i.parent()?.kind() !== "import_specifier") ?? declaration;
  return declaration;
}

/**
 * The identifier that declares the binding `identifier` refers to (the local
 * name of an import, a variable's name, a parameter), or null for a global.
 */
export function definitionOf(identifier: SgNode): SgNode | null {
  const file = fileOf(identifier);
  if (!unparsable.has(file)) {
    try {
      const found = symbols("tsx").definition.get(identifier)?.[0]?.node;
      return found ? bindingIdentifier(found, identifier.text()) : null;
    } catch {
      unparsable.add(file);
    }
  }
  return syntacticDefinition(identifier);
}

/** Whether `identifier` refers to the binding `declaration` declares. */
export function refersTo(identifier: SgNode, declaration: SgNode): boolean {
  if (identifier.text() !== declaration.text()) return false;
  if (same(identifier, declaration)) return true;
  return same(definitionOf(identifier), declaration);
}

const REFERENCE_KINDS = ["identifier", "shorthand_property_identifier", "type_identifier"];

/** The references to the binding `declaration` declares, in `within` (its file by default), the declaration itself left out. */
export function referencesOf(declaration: SgNode, within?: SgNode): SgNode[] {
  const root = within ?? declaration.getRoot().root();
  const name = declaration.text();
  return root
    .findAll({ rule: { any: REFERENCE_KINDS.map((kind) => ({ kind })) } })
    .filter((n) => n.text() === name && !same(n, declaration) && refersTo(n, declaration));
}
