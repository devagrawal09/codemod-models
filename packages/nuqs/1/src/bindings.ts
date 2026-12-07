import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";

const MODULES = ["nuqs", "nuqs/server", "nuqs/parsers"];

/** A module whose exports are nuqs's: `nuqs`, `nuqs/server`, `nuqs/parsers`. */
export function isNuqsModule(specifier: string): boolean {
  return MODULES.includes(specifier);
}

/** A nuqs export a node refers to. `name` is `"*"` for the module itself (`import * as nuqs`). */
export interface ApiRef {
  module: string;
  name: string;
}

export function languageOf(node: SgNode): AnalysisLanguage {
  const file = node.getRoot().filename();
  if (/\.tsx$/.test(file)) return "tsx";
  if (/\.[mc]?ts$/.test(file)) return "typescript";
  if (/\.jsx$/.test(file)) return "jsx";
  return "javascript";
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/** Wrappers that don't change a value: `(x)`, `x as T`, `x satisfies T`, `x!`. */
export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    if (current.is("parenthesized_expression")) current = namedChildren(current)[0] ?? null;
    else if (current.is("as_expression") || current.is("satisfies_expression") || current.is("non_null_expression")) {
      current = namedChildren(current)[0] ?? null;
    } else return current;
  }
  return null;
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

/** `src/tabs.ts:12`, for error messages. */
export function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

/**
 * The nuqs export `expr` refers to: an identifier bound to an import from a
 * nuqs module (through aliases, workspace re-exports and `require`), or a
 * member of a namespace import (`nuqs.parseAsInteger`). Null for anything
 * else, including a local function named like a nuqs one.
 */
export function apiOf(expr: SgNode | null | undefined): ApiRef | null {
  const node = strip(expr);
  if (!node) return null;
  if (node.is("member_expression")) {
    const object = apiOf(node.field("object"));
    const property = node.field("property")?.text();
    if (!object || object.name !== "*" || !property) return null;
    return { module: object.module, name: property };
  }
  if (!node.is("identifier") && !node.is("type_identifier")) return null;
  return bindingOf(node);
}

function bindingOf(name: SgNode): ApiRef | null {
  const definition = symbols(languageOf(name)).definition.get(name)?.[0];
  if (!definition) return null;
  const node = definition.node;

  // nuqs itself, when the workspace installs it and the definition resolves there.
  const file = node.getRoot().filename();
  const installed = /node_modules\/nuqs\/(?:dist\/)?([\w-/]*)/.exec(file);
  if (installed) return { module: "nuqs", name: definition.exportName ?? name.text() };

  const owner = node.ancestors().find((a) => a.is("import_statement") || a.is("export_statement"));
  const statement = node.is("import_statement") ? node : owner;
  if (statement) {
    const module = unquote(statement.field("source")?.text() ?? "");
    if (!isNuqsModule(module)) return null;
    return { module, name: importedName(node, name.text()) };
  }

  // const { useQueryState } = require("nuqs")
  const declarator = node.is("variable_declarator")
    ? node
    : node.ancestors().find((a) => a.is("variable_declarator"));
  const value = declarator?.field("value");
  if (value?.is("call_expression") && value.field("function")?.text() === "require") {
    const module = unquote(namedChildren(value.field("arguments"))[0]?.text() ?? "");
    if (!isNuqsModule(module) || !declarator) return null;
    const pattern = declarator.field("name");
    if (pattern?.is("identifier")) return { module, name: "*" };
    const local = name.text();
    for (const property of pattern?.children() ?? []) {
      if (property.is("shorthand_property_identifier_pattern") && property.text() === local) {
        return { module, name: local };
      }
      if (property.is("pair_pattern") && property.field("value")?.text() === local) {
        return { module, name: property.field("key")?.text() ?? local };
      }
    }
  }
  return null;
}

function importedName(node: SgNode, local: string): string {
  const specifier = node.is("import_specifier") || node.is("export_specifier")
    ? node
    : node.ancestors().find((a) => a.is("import_specifier") || a.is("export_specifier"));
  if (specifier) return specifier.field("name")?.text() ?? local;
  return "*";
}

/** Whether `expr` is nuqs's export `name`, from any nuqs module. */
export function isApi(expr: SgNode | null | undefined, name: string): boolean {
  return apiOf(expr)?.name === name;
}
