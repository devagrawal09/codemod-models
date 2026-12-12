// A syntactic stand-in for jssg's semantic analysis, used for files it can't
// parse (JSX in a .js file): what an identifier refers to, found by walking
// up the scopes (parameters, block and program declarations, imports, loop
// and catch bindings).

import type { SgNode } from "codemod/ast-grep";
import { FUNCTION_KINDS, named } from "./ast.ts";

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
function declaredBy(statement: SgNode): SgNode[] {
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

/** The identifier declaring what `identifier` refers to, or null for a global; scopes only, `var` hoisting across blocks ignored. */
export function syntacticDefinition(identifier: SgNode): SgNode | null {
  const name = identifier.text();
  for (let scope = identifier.parent(); scope; scope = scope.parent()) {
    const found = declaredIn(scope, name);
    if (found) return found;
  }
  return null;
}
