import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";

/** The modules whose exports are React's. */
export const REACT_MODULES = [
  "react",
  "react-dom",
  "react-dom/client",
  "react-dom/server",
  "react-dom/test-utils",
] as const;
export type ReactModule = (typeof REACT_MODULES)[number];

/** A React export a node refers to. `name` is `"*"` for the module itself (`import React`, `import * as React`). */
export interface ApiRef {
  module: ReactModule;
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

function reactModule(specifier: string): ReactModule | null {
  return (REACT_MODULES as readonly string[]).includes(specifier)
    ? (specifier as ReactModule)
    : null;
}

/**
 * The React export `expr` refers to: an identifier bound to an import from a
 * React module (through aliases, workspace barrels and `require`), or a member
 * of a namespace one (`React.useState`). Null for anything else, including a
 * local function that happens to share a React name.
 */
export function apiOf(expr: SgNode | null | undefined): ApiRef | null {
  if (!expr) return null;
  if (expr.is("parenthesized_expression")) return apiOf(expr.child(1));
  if (expr.is("member_expression")) {
    const object = apiOf(expr.field("object"));
    const property = expr.field("property")?.text();
    if (!object || object.name !== "*" || !property) return null;
    return { module: object.module, name: property };
  }
  if (!expr.is("identifier") && !expr.is("type_identifier")) return null;
  return bindingOf(expr);
}

function bindingOf(name: SgNode): ApiRef | null {
  const definition = symbols(languageOf(name)).definition.get(name)?.[0];
  if (!definition) return null;
  const node = definition.node;

  // React itself, when the workspace installs it and the definition resolves there.
  const file = node.getRoot().filename();
  const installed = /node_modules\/(?:@types\/)?(react(?:-dom)?)\//.exec(file);
  if (installed) {
    return { module: installed[1] as ReactModule, name: definition.exportName ?? name.text() };
  }

  const owner = node.ancestors().find((a) => a.is("import_statement") || a.is("export_statement"));
  const statement = node.is("import_statement") ? node : owner;
  if (statement) {
    const module = reactModule(unquote(statement.field("source")?.text() ?? ""));
    if (!module) return null;
    return { module, name: importedName(node, name.text()) };
  }

  // const { useState } = require("react"); const React = require("react")
  const declarator = node.is("variable_declarator")
    ? node
    : node.ancestors().find((a) => a.is("variable_declarator"));
  const value = declarator?.field("value");
  if (value?.is("call_expression") && value.field("function")?.text() === "require") {
    const argument = value.field("arguments")?.child(1);
    const module = reactModule(unquote(argument?.text() ?? ""));
    if (!module || !declarator) return null;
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
  // A default or namespace import, or `export * as React from "react"`.
  return "*";
}

/** Whether `expr` is React's `module` export `name` (any module when `module` is omitted). */
export function isApi(expr: SgNode | null | undefined, name: string, module?: ReactModule): boolean {
  const ref = apiOf(expr);
  return !!ref && ref.name === name && (module === undefined || ref.module === module);
}
