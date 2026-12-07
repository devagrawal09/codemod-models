import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";

export function languageOf(path: string): AnalysisLanguage {
  if (path.endsWith(".tsx")) return "tsx";
  if (path.endsWith(".jsx")) return "jsx";
  if (/\.[mc]?js$/.test(path)) return "javascript";
  return "typescript";
}

/** `file:line` of a node, for error messages. */
export function where(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

export function unquote(text: string): string {
  return text.slice(1, -1);
}

/** Strips `( )`, `as T`, `satisfies T` and `!` around an expression. */
export function unwrap(node: SgNode): SgNode {
  let current = node;
  for (;;) {
    const kind = current.kind();
    if (kind === "parenthesized_expression" || kind === "as_expression" || kind === "satisfies_expression" || kind === "non_null_expression") {
      const inner = current.children().find((c) => c.isNamed() && c.kind() !== "comment");
      if (!inner) return current;
      current = inner;
    } else return current;
  }
}

export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return unquote(node.text());
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return unquote(node.text());
  return null;
}

/** A property of an object literal by key, as the pair (or shorthand or method) node. */
export function propertyOf(object: SgNode | null | undefined, key: string): SgNode | null {
  return propertiesOf(object).find((p) => p.key === key)?.node ?? null;
}

/** The value of a property node: a pair's value, or the shorthand or method itself. */
export function propertyValue(property: SgNode | null | undefined): SgNode | null {
  if (!property) return null;
  if (property.kind() === "pair") return property.field("value");
  return property;
}

export interface Property {
  key: string;
  node: SgNode;
  value: SgNode;
}

/** The properties of an object literal with a static key, in order. Spreads and computed keys are left out. */
export function propertiesOf(object: SgNode | null | undefined): Property[] {
  if (!object || object.kind() !== "object") return [];
  const out: Property[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const k = child.field("key");
      const value = child.field("value");
      if (!k || !value || k.kind() === "computed_property_name") continue;
      out.push({ key: k.kind() === "string" ? unquote(k.text()) : k.text(), node: child, value });
    } else if (child.kind() === "shorthand_property_identifier") {
      out.push({ key: child.text(), node: child, value: child });
    } else if (child.kind() === "method_definition") {
      const name = child.field("name");
      if (name && name.kind() !== "computed_property_name") out.push({ key: name.text(), node: child, value: child });
    }
  }
  return out;
}

export function argumentsOf(call: SgNode): SgNode[] {
  return call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

export function firstArgument(call: SgNode): SgNode | null {
  return argumentsOf(call)[0] ?? null;
}

/** The definition a name lands on. `definition` stops at the import of a destructured export (`export const { a } = x`), so an import it stops at is followed with `resolveExport`. */
function definitionOf(node: SgNode): SgNode | null {
  let def: SgNode | undefined;
  try {
    def = symbols(languageOf(node.getRoot().filename())).definition.get(node)?.[0]?.node;
  } catch {
    return null;
  }
  if (!def) return null;
  const spec = [def, ...def.ancestors()].find((n) => n.kind() === "import_specifier");
  const statement = spec?.ancestors().find((n) => n.kind() === "import_statement");
  const source = statement?.field("source");
  if (!spec || !source) return def;
  const specifier = unquote(source.text());
  const name = spec.field("name")!.text();
  try {
    const resolved = def.getRoot().resolveExport(specifier, name)?.node;
    if (resolved) return resolved;
    const edge = symbols(languageOf(def.getRoot().filename())).imports.get(def.getRoot().root())
      ?.find((e) => (e as unknown as { specifier?: string }).specifier === specifier);
    return (edge && destructuredExport(edge.node, name)) ?? def;
  } catch {
    return def;
  }
}

/** The binding `name` in a module's `export const { name } = value`. */
function destructuredExport(module: SgNode, name: string): SgNode | null {
  for (const statement of module.children().filter((c) => c.kind() === "export_statement")) {
    for (const pattern of statement.findAll({ rule: { kind: "object_pattern" } })) {
      for (const child of pattern.children()) {
        if (child.kind() === "shorthand_property_identifier_pattern" && child.text() === name) return child;
        if (child.kind() === "pair_pattern" && child.field("value")?.text() === name) return child.field("value");
      }
    }
  }
  return null;
}

/** The declaration a local name points at (its `variable_declarator`), following imports across files. */
export function declaratorOf(node: SgNode): SgNode | null {
  if (node.kind() !== "identifier") return null;
  const def = definitionOf(node);
  return (def && [def, ...def.ancestors()].find((n) => n.kind() === "variable_declarator")) ?? null;
}

/** The value of a `const` an identifier names, across files; null for `let`, parameters and the rest. */
export function constValueOf(node: SgNode): SgNode | null {
  const declarator = declaratorOf(node);
  const declaration = declarator?.parent();
  if (!declarator || declaration?.kind() !== "lexical_declaration" || !declaration.text().startsWith("const")) return null;
  const value = declarator.field("value");
  return value ? unwrap(value) : null;
}

/** The function a callee names: an arrow or function expression held by a `const`, or a function declaration. */
export function functionOf(callee: SgNode): SgNode | null {
  const target = unwrap(callee);
  if (target.kind() === "arrow_function" || target.kind() === "function_expression") return target;
  if (target.kind() === "member_expression") {
    const object = target.field("object");
    const name = target.field("property")?.text();
    const holder = object ? objectLiteralOf(object) : null;
    const value = name ? propertyValue(propertyOf(holder, name)) : null;
    if (!value) return null;
    if (value.kind() === "method_definition") return value;
    return functionOf(value);
  }
  if (target.kind() !== "identifier") return null;
  const value = constValueOf(target);
  if (value && (value.kind() === "arrow_function" || value.kind() === "function_expression")) return value;
  try {
    const def = symbols(languageOf(target.getRoot().filename())).definition.get(target)?.[0]?.node;
    const fn = def && [def, ...def.ancestors()].find((n) => n.kind() === "function_declaration");
    return fn ?? null;
  } catch {
    return null;
  }
}

/** The object literal an expression is, or a `const` it names holds (`todoKeys` in `todoKeys.all`). */
export function objectLiteralOf(node: SgNode): SgNode | null {
  const target = unwrap(node);
  if (target.kind() === "object") return target;
  if (target.kind() === "identifier") {
    const value = constValueOf(target);
    return value?.kind() === "object" ? value : null;
  }
  if (target.kind() === "member_expression") {
    const holder = target.field("object") ? objectLiteralOf(target.field("object")!) : null;
    const value = propertyValue(propertyOf(holder, target.field("property")?.text() ?? ""));
    return value ? objectLiteralOf(value) : null;
  }
  return null;
}

/** The expression a function returns: an expression body, or the only `return` of a block. */
export function returnedExpression(fn: SgNode): SgNode | null {
  const body = fn.field("body");
  if (!body) return null;
  if (body.kind() !== "statement_block") return unwrap(body);
  const returns = body.children().filter((c) => c.kind() === "return_statement");
  if (returns.length !== 1 || body.findAll({ rule: { kind: "return_statement" } }).length !== 1) return null;
  const value = returns[0]!.children().find((c) => c.isNamed() && c.kind() !== "comment");
  return value ? unwrap(value) : null;
}

/**
 * An options argument as written and the object literal it gives: the
 * argument itself, or what a getter returns (`() => ({ ... })`, as Solid and
 * Angular take them).
 */
export function optionsObjectOf(argument: SgNode | null): { argumentNode: SgNode | null; objectNode: SgNode | null; getterNode: SgNode | null } {
  if (!argument) return { argumentNode: null, objectNode: null, getterNode: null };
  const target = unwrap(argument);
  if (target.kind() === "object") return { argumentNode: argument, objectNode: target, getterNode: null };
  if (target.kind() === "arrow_function" || target.kind() === "function_expression") {
    const returned = returnedExpression(target);
    return { argumentNode: argument, objectNode: returned?.kind() === "object" ? returned : null, getterNode: target };
  }
  return { argumentNode: argument, objectNode: null, getterNode: null };
}

const FILE_CACHES = new Map<string, Map<string, { text: string; value: unknown }>>();

/**
 * A value computed once per file and kind. jssg hands out a new wrapper for
 * the same node on every `getRoot().root()`, so a cache can't live on the
 * node; it is keyed by file name and checked against the file's text.
 */
export function perFile<T>(kind: string, node: SgNode, build: (root: SgNode) => T): T {
  const root = node.getRoot().root();
  const file = node.getRoot().filename();
  const text = root.text();
  let byFile = FILE_CACHES.get(kind);
  if (!byFile) FILE_CACHES.set(kind, (byFile = new Map()));
  const hit = byFile.get(file);
  if (hit && hit.text === text) return hit.value as T;
  const value = build(root);
  byFile.set(file, { text, value });
  return value;
}
