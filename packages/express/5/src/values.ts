import { parse, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { files } from "codemod/files";
import { definitionOf, langOf, requiredModule, unquote, unwrap } from "./bindings.ts";

/** The program node of the module `specifier` names from `node`'s file (an import or a `require()`), or null. */
export function moduleOf(node: SgNode, specifier: string): SgNode | null {
  const program = node.getRoot().root();
  try {
    const edges = symbols(langOf(program)).imports.get(program) ?? [];
    const found = edges.find((e) => e.specifier === specifier)?.node;
    if (found) return found;
  } catch {
    // Semantic analysis is off for the step: fall through.
  }
  return relativeModule(node.getRoot().filename(), specifier);
}

const parsed = new Map<string, SgNode | null>();

/**
 * A relative specifier's file, read and parsed directly. The import graph
 * treats everything under node_modules as installed, but some projects keep
 * their own packages there (Node-RED tracks packages/node_modules).
 */
function relativeModule(from: string, specifier: string): SgNode | null {
  if (!specifier.startsWith(".") || !from.includes("node_modules/")) return null;
  const parts = from.split("/").slice(0, -1);
  for (const piece of specifier.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== ".") parts.push(piece);
  }
  const base = parts.join("/");
  for (const candidate of [base, ...EXTENSIONS.map((e) => `${base}${e}`), ...EXTENSIONS.map((e) => `${base}/index${e}`)]) {
    if (parsed.has(candidate)) return parsed.get(candidate)!;
    try {
      if (!/\.[cm]?[jt]sx?$/.test(candidate) || !files.exists(candidate)) continue;
      const root = parse({ path: candidate, text: files.read(candidate) }, { language: /\.[cm]?tsx?$/.test(candidate) ? "typescript" : "javascript" }).root();
      parsed.set(candidate, root);
      return root;
    } catch {
      parsed.set(candidate, null);
    }
  }
  return null;
}

const EXTENSIONS = [".js", ".cjs", ".mjs", ".ts", ".cts", ".mts"];

/**
 * What a CommonJS or ES module exports as `name` (`default` for
 * `module.exports = x` and `export default x`): the value expression, or a
 * function or class declaration. Null when it can't tell.
 */
export function exportedValue(program: SgNode, name: string, depth = 0): SgNode | null {
  if (depth > 6) return null;
  let found: SgNode | null = null;
  for (const statement of program.children()) {
    // `module.exports = x`, and assignment chains: `var app = module.exports = express()`, `module.exports = app = x`.
    const chains = statement.is("expression_statement")
      ? statement.children().filter((c) => c.is("assignment_expression"))
      : statement.is("variable_declaration") || statement.is("lexical_declaration")
        ? statement.findAll({ rule: { kind: "variable_declarator" } }).flatMap((d) => (d.field("value")?.is("assignment_expression") ? [d.field("value")!] : []))
        : [];
    for (let assignment of chains) {
      const targets: string[] = [];
      while (assignment.is("assignment_expression")) {
        targets.push(assignment.field("left")?.text().replace(/\s+/g, "") ?? "");
        const next = assignment.field("right");
        if (!next) break;
        assignment = unwrap(next) ?? next;
      }
      const right = assignment;
      for (const target of targets) {
        if (target === "module.exports") {
          if (name === "default") found = right;
          else if (right.is("object")) {
            const value = objectMember(right, name);
            if (value) found = value;
          }
        } else if (target === `module.exports.${name}` || target === `exports.${name}`) {
          found = right;
        }
      }
    }
    if (statement.is("expression_statement")) continue;
    if (!statement.is("export_statement")) continue;
    const declaration = statement.field("declaration");
    const value = statement.field("value");
    if (name === "default" && value) found = unwrap(value);
    if (name === "default" && declaration && statement.text().startsWith("export default")) found = declaration;
    if (declaration && name !== "default") {
      if ((declaration.is("function_declaration") || declaration.is("class_declaration")) && declaration.field("name")?.text() === name) found = declaration;
      for (const declarator of declaration.findAll({ rule: { kind: "variable_declarator" } })) {
        if (declarator.field("name")?.text() === name) found = unwrap(declarator.field("value"));
      }
    }
    const source = statement.field("source");
    for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
      const exported = (spec.field("alias") ?? spec.field("name"))?.text();
      if (exported !== name) continue;
      const local = spec.field("name")!.text();
      if (source) {
        const target = moduleOf(program, unquote(source.text()));
        found = target ? exportedValue(target, local, depth + 1) : null;
      } else {
        found = topLevelValue(program, local);
      }
    }
  }
  if (found?.is("identifier")) return topLevelValue(program, found.text()) ?? found;
  return found;
}

/** The value of an object literal's property `name` (`{ name: v }`, `{ name }`, a method), or null. */
export function objectMember(object: SgNode, name: string): SgNode | null {
  for (const prop of object.children()) {
    if (prop.is("pair") && unquote(prop.field("key")?.text() ?? "") === name) return unwrap(prop.field("value"));
    if (prop.is("shorthand_property_identifier") && prop.text() === name) return topLevelValue(object.getRoot().root(), name) ?? prop;
    if (prop.is("method_definition") && prop.field("name")?.text() === name) return prop;
  }
  return null;
}

/** The value a top-level `const`/`let`/`var` or function declaration named `name` holds in `program`. */
export function topLevelValue(program: SgNode, name: string): SgNode | null {
  for (const statement of program.children()) {
    const declaration = statement.is("export_statement") ? statement.field("declaration") : statement;
    if (!declaration) continue;
    if ((declaration.is("function_declaration") || declaration.is("class_declaration")) && declaration.field("name")?.text() === name) return declaration;
    if (declaration.is("lexical_declaration") || declaration.is("variable_declaration")) {
      for (const declarator of declaration.children().filter((c) => c.is("variable_declarator"))) {
        if (declarator.field("name")?.text() === name) return unwrap(declarator.field("value"));
      }
    }
  }
  return null;
}

/**
 * What a name at `node` stands for: the value it is declared with, a
 * function declaration, or, for a name bound by an import or a `require()` of
 * a workspace module, what that module exports. Null when it is a parameter,
 * or the analysis can't tell.
 */
export function valueOf(node: SgNode): SgNode | null {
  if (!node.is("identifier")) return null;
  const definition = definitionOf(node);
  if (!definition) return null;
  for (const candidate of [definition, ...definition.ancestors()]) {
    if (candidate.is("variable_declarator")) {
      const name = candidate.field("name");
      const value = unwrap(candidate.field("value"));
      // `let app; … app = express();`: the value it is assigned later.
      if (name?.is("identifier") && (!value || /^(undefined|null)$/.test(value.text()))) return assignedValue(candidate, name);
      if (!value) return null;
      if (name?.is("identifier")) return requiredValue(value) ?? value;
      if (name?.is("object_pattern")) {
        // const { list } = require("./ctrl")
        const module = requiredModule(value);
        if (!module) return null;
        const key = destructuredKey(name, node.text());
        const target = key ? moduleOf(value, module) : null;
        return target && key ? exportedValue(target, key) : null;
      }
      return null;
    }
    if (candidate.is("function_declaration") || candidate.is("class_declaration")) return candidate;
    if (candidate.is("import_statement")) return importedValue(candidate, node.text());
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

/** What `require("./x")` (or `require("./x").name`) evaluates to in a workspace module, or null. */
export function requiredValue(node: SgNode): SgNode | null {
  const module = requiredModule(node);
  if (module) {
    const target = moduleOf(node, module);
    return target ? exportedValue(target, "default") : null;
  }
  if (node.is("member_expression")) {
    const inner = requiredModule(node.field("object"));
    const property = node.field("property")?.text();
    if (!inner || !property) return null;
    const target = moduleOf(node, inner);
    return target ? exportedValue(target, property) : null;
  }
  return null;
}

function destructuredKey(pattern: SgNode, local: string): string | null {
  for (const prop of pattern.children()) {
    if (prop.is("shorthand_property_identifier_pattern") && prop.text() === local) return local;
    if (prop.is("pair_pattern") && prop.field("value")?.text() === local) return unquote(prop.field("key")?.text() ?? "");
  }
  return null;
}

function importedValue(statement: SgNode, local: string): SgNode | null {
  const source = statement.field("source");
  if (!source) return null;
  const target = moduleOf(statement, unquote(source.text()));
  if (!target) return null;
  const clause = statement.find({ rule: { kind: "import_clause" } });
  for (const child of clause?.children() ?? []) {
    if (child.is("identifier") && child.text() === local) return exportedValue(target, "default");
    if (child.is("named_imports")) {
      for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
        if ((spec.field("alias") ?? spec.field("name"))?.text() === local) return exportedValue(target, unquote(spec.field("name")!.text()));
      }
    }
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
  }
  const parent = definition.parent();
  if (parent && (parent.is("arrow_function") && parent.field("parameter")?.key() === definition.key())) return definition;
  return null;
}

/**
 * What an expression stands for: a name's value (`valueOf`), a member of a
 * required or imported workspace module (`users.list` with
 * `const users = require("./users")`), a member of an object literal, or the
 * expression itself when it is a function, call or literal.
 */
export function resolveValue(node: SgNode | null | undefined, depth = 0): SgNode | null {
  const value = unwrap(node);
  if (!value || depth > 8) return null;
  if (value.is("identifier")) {
    const found = valueOf(value);
    return found && found.key() !== value.key() ? (resolveValue(found, depth + 1) ?? found) : found;
  }
  if (value.is("member_expression")) {
    const required = requiredValue(value);
    if (required) return resolveValue(required, depth + 1) ?? required;
    const object = unwrap(value.field("object"));
    const property = value.field("property")?.text();
    if (!object || !property) return null;
    if (object.is("identifier")) {
      const definition = definitionOf(object);
      const declarator = definition && [definition, ...definition.ancestors()].find((n) => n.is("variable_declarator"));
      const module = declarator ? requiredModule(declarator.field("value")) : null;
      if (module && declarator?.field("name")?.is("identifier")) {
        const target = moduleOf(object, module);
        const exported = target ? exportedValue(target, property) : null;
        if (exported) return resolveValue(exported, depth + 1) ?? exported;
        // module.exports = { list } or module.exports = new Controller()
        const whole = target ? exportedValue(target, "default") : null;
        if (whole?.is("object")) {
          const member = objectMember(whole, property);
          return member ? (resolveValue(member, depth + 1) ?? member) : null;
        }
        return null;
      }
      if (definition && [definition, ...definition.ancestors()].some((n) => n.is("import_statement"))) {
        const statement = [definition, ...definition.ancestors()].find((n) => n.is("import_statement"))!;
        const source = statement.field("source");
        const target = source ? moduleOf(statement, unquote(source.text())) : null;
        if (target && statement.find({ rule: { kind: "namespace_import" } })) {
          const exported = exportedValue(target, property);
          if (exported) return resolveValue(exported, depth + 1) ?? exported;
        }
      }
    }
    const base = resolveValue(object, depth + 1);
    if (base?.is("object")) {
      const member = objectMember(base, property);
      return member ? (resolveValue(member, depth + 1) ?? member) : null;
    }
    return null;
  }
  return value;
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

/** A number a node always is: a numeric literal or a `const` bound to one. */
export function numberOf(node: SgNode | null | undefined, depth = 0): number | null {
  const value = unwrap(node);
  if (!value || depth > 4) return null;
  if (value.is("number")) return Number(value.text());
  if (value.is("identifier")) return numberOf(valueOf(value), depth + 1);
  return null;
}

/** The value a declared-empty variable is assigned, when every assignment to it assigns the same expression (`app = express()` in each `before()`). */
function assignedValue(declarator: SgNode, name: SgNode): SgNode | null {
  const scope = declarator.ancestors().find((a) => a.is("statement_block") || a.is("program"));
  if (!scope) return null;
  const values: SgNode[] = [];
  for (const assignment of scope.findAll({ rule: { kind: "assignment_expression", has: { field: "left", kind: "identifier", regex: `^${name.text().replace(/\$/g, "\\$")}$` } } })) {
    const definition = definitionOf(assignment.field("left")!);
    if (definition && !declarator.contains(definition) && definition.key() !== declarator.key()) continue;
    const right = unwrap(assignment.field("right"));
    if (right) values.push(right);
  }
  if (!values.length || values.some((v) => v.text() !== values[0].text())) return null;
  return requiredValue(values[0]) ?? values[0];
}
