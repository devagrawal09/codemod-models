import { FUNCTION_KINDS, named, same, type Node } from "./ast.ts";

/** The names a binding pattern (`x`, `{ a, b: c }`, `[d, ...e]`, `f = 1`) declares, as their nodes. */
export function patternNames(pattern: Node | null | undefined): Node[] {
  if (!pattern) return [];
  switch (pattern.kind()) {
    case "identifier":
    case "shorthand_property_identifier_pattern":
      return [pattern];
    case "object_pattern":
    case "array_pattern":
      return named(pattern).flatMap(patternNames);
    case "pair_pattern":
      return patternNames(pattern.field("value"));
    case "assignment_pattern":
    case "object_assignment_pattern":
      return patternNames(pattern.field("left"));
    case "rest_pattern":
      return named(pattern).flatMap(patternNames);
    case "required_parameter":
    case "optional_parameter":
      return patternNames(pattern.field("pattern"));
    default:
      return [];
  }
}

function paramsOf(fn: Node): Node[] {
  const params = fn.field("parameters");
  if (params) return named(params).flatMap(patternNames);
  const single = fn.field("parameter");
  return single ? patternNames(single) : [];
}

/** The names a statement declares in the block it sits in (`var` included, hoisting aside). */
function declaredBy(statement: Node): Node[] {
  switch (statement.kind()) {
    case "lexical_declaration":
    case "variable_declaration":
      return named(statement).filter((d) => d.kind() === "variable_declarator").flatMap((d) => patternNames(d.field("name")));
    case "function_declaration":
    case "generator_function_declaration":
    case "class_declaration": {
      const name = statement.field("name");
      return name ? [name] : [];
    }
    case "import_statement":
      return statement.findAll({ rule: { kind: "identifier", inside: { kind: "import_clause", stopBy: "end" } } });
    case "export_statement": {
      const declaration = statement.field("declaration");
      return declaration ? declaredBy(declaration) : [];
    }
    default:
      return [];
  }
}

/** Every node that declares `name` and whose scope holds `node`; empty when `name` is free there. */
export function declarationsOf(node: Node, name: string): Node[] {
  const found: Node[] = [];
  for (let scope = node.parent(); scope; scope = scope.parent()) {
    const kind = scope.kind();
    if (FUNCTION_KINDS.has(kind)) {
      found.push(...paramsOf(scope).filter((p) => p.text() === name));
      const own = scope.field("name");
      if (own && own.text() === name && kind !== "function_declaration" && kind !== "method_definition") found.push(own);
    }
    if (kind === "catch_clause") found.push(...patternNames(scope.field("parameter")).filter((p) => p.text() === name));
    if (kind === "class" || kind === "class_declaration") {
      const own = scope.field("name");
      if (own && own.text() === name && kind === "class") found.push(own);
    }
    if (kind === "for_statement") found.push(...declaredBy(scope.field("initializer") ?? scope).filter((p) => p.text() === name));
    if (kind === "for_in_statement" && scope.field("kind")) found.push(...patternNames(scope.field("left")).filter((p) => p.text() === name));
    if (["program", "statement_block", "switch_case", "switch_default"].includes(kind)) {
      for (const statement of named(scope)) found.push(...declaredBy(statement).filter((n) => n.text() === name));
    }
  }
  return found;
}

/** Whether an identifier named like a free variable (`require`, `__dirname`) is a local binding where it's used. */
export function isShadowed(node: Node): boolean {
  return declarationsOf(node, node.text()).length > 0;
}

/** Whether `node` is itself the declaring occurrence of its name. */
export function isDeclaration(node: Node): boolean {
  return declarationsOf(node, node.text()).some((d) => same(d, node));
}
