import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";

/**
 * The modules that serve Zod 4 in the file being read. `zod()` sets it per
 * file before each helper runs (from the package's version, or every Zod 4
 * module under `checkVersion: false`).
 */
let modules: readonly string[] = ["zod", "zod/v4", "zod/mini", "zod/v4/mini", "zod/v4-mini", "zod/v4/core"];

/** Modules that serve Zod Mini, the functional API (`z.optional(z.string())`). */
export const MINI_MODULES = ["zod/mini", "zod/v4/mini", "zod/v4-mini"];

export function useModules(list: readonly string[]): void {
  modules = list;
}

/** The modules that serve Zod 4 in the file being read. */
export function currentModules(): readonly string[] {
  return modules;
}

export function isZodModule(specifier: string): boolean {
  return modules.includes(specifier);
}

/**
 * A Zod export a node refers to. `name` is `"*"` for the namespace itself:
 * `import { z } from "zod"`, `import * as z from "zod"`, `import z from "zod"`.
 */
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

/** Wrappers that don't change a value: `(x)`, `x as T`, `x satisfies T`, `x!`, `await x`. */
export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    if (
      current.is("parenthesized_expression") ||
      current.is("as_expression") ||
      current.is("satisfies_expression") ||
      current.is("non_null_expression") ||
      current.is("await_expression")
    ) {
      current = namedChildren(current)[0] ?? null;
    } else return current;
  }
  return null;
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

/** `src/user.ts:12`, for error messages. */
export function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

/**
 * The Zod export `expr` refers to: an identifier bound to an import from a
 * Zod 4 module (through aliases, workspace re-exports and `require`), a
 * member of the namespace (`z.string`, `z.coerce.number` as `coerce.number`,
 * `z.iso.datetime` as `iso.datetime`),
 * or a type name (`z.ZodTypeAny`, `ZodError`). Null for anything else,
 * including a local function named like a Zod one.
 */
export function apiOf(expr: SgNode | null | undefined): ApiRef | null {
  const node = strip(expr);
  if (!node) return null;
  if (node.is("member_expression") || node.is("nested_type_identifier") || node.is("nested_identifier")) {
    const parts = namedChildren(node);
    const objectNode = node.is("member_expression") ? node.field("object") : parts[0];
    const property = node.is("member_expression") ? node.field("property")?.text() : parts[parts.length - 1]?.text();
    const object = apiOf(objectNode);
    if (!object || !property) return null;
    if (object.name === "*") return { module: object.module, name: property };
    if (NAMESPACES.includes(object.name)) return { module: object.module, name: `${object.name}.${property}` };
    return null;
  }
  if (!node.is("identifier") && !node.is("type_identifier")) return null;
  return bindingOf(node);
}

/** Exports whose members are factories too: `z.coerce.number()`. */
const NAMESPACES = ["coerce", "iso", "locales"];

function bindingOf(name: SgNode): ApiRef | null {
  const definition = symbols(languageOf(name)).definition.get(name)?.[0];
  if (!definition) return null;
  const node = definition.node;

  // Zod itself, when the workspace installs it and the definition resolves there.
  const file = node.getRoot().filename();
  // Zod 4's own files live under node_modules/zod/v4/; anything else there isn't Zod 4.
  if (/node_modules\/zod\//.test(file)) {
    const installed = /node_modules\/zod\/v4\/(?:(mini|core)\/)?/.exec(file);
    if (!installed) return null;
    const served = installed[1] === "mini" ? "zod/v4/mini" : installed[1] === "core" ? "zod/v4/core" : "zod/v4";
    if (!isZodModule(served)) return null;
    const exported = definition.exportName ?? name.text();
    return { module: served, name: exported === "z" ? "*" : exported };
  }

  const owner = node.ancestors().find((a) => a.is("import_statement") || a.is("export_statement"));
  const statement = node.is("import_statement") ? node : owner;
  if (statement) {
    const module = unquote(statement.field("source")?.text() ?? "");
    if (!isZodModule(module)) return null;
    return { module, name: importedName(node, name.text()) };
  }

  // const { z } = require("zod")
  const declarator = node.is("variable_declarator")
    ? node
    : node.ancestors().find((a) => a.is("variable_declarator"));
  const value = declarator?.field("value");
  if (value?.is("call_expression") && value.field("function")?.text() === "require") {
    const module = unquote(namedChildren(value.field("arguments"))[0]?.text() ?? "");
    if (!isZodModule(module) || !declarator) return null;
    const pattern = declarator.field("name");
    if (pattern?.is("identifier")) return { module, name: "*" };
    const local = name.text();
    for (const property of pattern?.children() ?? []) {
      if (property.is("shorthand_property_identifier_pattern") && property.text() === local) {
        return { module, name: local === "z" ? "*" : local };
      }
      if (property.is("pair_pattern") && property.field("value")?.text() === local) {
        const key = property.field("key")?.text() ?? local;
        return { module, name: key === "z" ? "*" : key };
      }
    }
  }
  return null;
}

function importedName(node: SgNode, local: string): string {
  const specifier = node.is("import_specifier") || node.is("export_specifier")
    ? node
    : node.ancestors().find((a) => a.is("import_specifier") || a.is("export_specifier"));
  if (specifier) {
    const name = specifier.field("name")?.text() ?? local;
    return name === "z" ? "*" : name;
  }
  return "*"; // import * as z, import z from "zod"
}
