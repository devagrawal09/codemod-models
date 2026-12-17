import { parse, type SgNode, type SgRoot } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { files } from "codemod/files";
import { unknownFact, type UnknownFact } from "./facts.ts";

export type ScriptLanguage = "tsx" | "typescript" | "javascript";

/** The language a path parses as, or null when it is not a script. */
export function languageOfPath(path: string): ScriptLanguage | null {
  if (/\.tsx$/.test(path)) return "tsx";
  if (/\.(ts|mts|cts)$/.test(path)) return "typescript";
  if (/\.(js|jsx|mjs|cjs)$/.test(path)) return "javascript";
  return null;
}

/** The target-relative path of the file `node` is in. */
export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/");
}

export function languageOf(node: SgNode): ScriptLanguage {
  const lang = languageOfPath(fileOf(node));
  if (!lang) throw new Error(`${fileOf(node)} is not a JavaScript or TypeScript file`);
  return lang;
}

/** `file:line` for error messages. */
export function where(node: SgNode): string {
  return `${fileOf(node)}:${node.range().start.line + 1}`;
}

/** Parse another file of the target, so edits on it carry its path. */
export function parseFile(path: string): SgRoot {
  const language = languageOfPath(path);
  if (!language) throw new Error(`${path} is not a JavaScript or TypeScript file`);
  return parse({ path, text: files.read(path), language });
}

/** The text of a string literal node, without quotes; null for anything else (templates with holes included). */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") {
    const fragment = node.find({ rule: { kind: "string_fragment" } });
    return fragment ? fragment.text() : "";
  }
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) {
    return node.text().slice(1, -1);
  }
  return null;
}


/** One name a file imports from a `next` module. */
export interface NextImport {
  /** The import statement. */
  node: SgNode;
  /** `next/navigation`, `next/font/google`, `next`. */
  module: string;
  /** The exported name, `default`, or `*` for a namespace import. */
  imported: string;
  /** The local binding. */
  localNode: SgNode;
  local: string;
  /** `import type` or an inline `type` specifier. */
  typeOnly: boolean;
}

export function isNextModule(source: string): boolean {
  return source === "next" || source.startsWith("next/");
}

/** Every name the file imports from `next` and `next/*`. */
export function findNextImports(node: SgNode): NextImport[] {
  const out: NextImport[] = [];
  for (const statement of node.getRoot().root().findAll({ rule: { kind: "import_statement" } })) {
    const module = stringValue(statement.field("source"));
    if (!module || !isNextModule(module)) continue;
    out.push(...importedNames(statement, module));
  }
  return out;
}

function importedNames(statement: SgNode, module: string): NextImport[] {
  const out: NextImport[] = [];
  const statementType = /^import\s+type\b/.test(statement.text());
  const clause = statement.find({ rule: { kind: "import_clause" } });
  if (!clause) return out;
  for (const child of clause.children()) {
    if (child.kind() === "identifier") {
      out.push({ node: statement, module, imported: "default", localNode: child, local: child.text(), typeOnly: statementType });
    } else if (child.kind() === "namespace_import") {
      const id = child.find({ rule: { kind: "identifier" } })!;
      out.push({ node: statement, module, imported: "*", localNode: id, local: id.text(), typeOnly: statementType });
    } else if (child.kind() === "named_imports") {
      for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
        const name = spec.field("name")!;
        const alias = spec.field("alias") ?? name;
        out.push({
          node: statement,
          module,
          imported: name.text(),
          localNode: alias,
          local: alias.text(),
          typeOnly: statementType || /^type\s/.test(spec.text()),
        });
      }
    }
  }
  return out;
}

/**
 * The `next` import an identifier means, through aliases and workspace
 * re-exports (`symbols(lang).definition`), null for a known non-Next binding,
 * or an unknown fact when symbol provenance isn't available. `ns.cookies` with
 * `import * as ns from "next/headers"` means `cookies` of `next/headers`.
 */
export type NextImportResolution = { module: string; imported: string; kind?: never }
  | (UnknownFact & { module?: never; imported?: never });

export function unknownBinding(node: SgNode): UnknownFact {
  return unknownFact(fileOf(node), node.range().start.line + 1, `cannot resolve the origin of ${node.text()}`);
}

export function nextImportOf(identifier: SgNode): NextImportResolution | null {
  if (identifier.kind() === "member_expression") {
    const object = identifier.field("object");
    const property = identifier.field("property");
    if (!object || !property || object.kind() !== "identifier") return null;
    const ns = nextImportOf(object);
    if (ns?.kind === "unknown") return ns;
    return ns && ns.imported === "*" ? { module: ns.module, imported: property.text() } : null;
  }
  if (identifier.kind() !== "identifier" && identifier.kind() !== "jsx_identifier"
    && identifier.kind() !== "type_identifier") return null;
  const lang = languageOf(identifier);
  let def: SgNode | undefined;
  try {
    def = symbols(lang).definition.get(identifier)?.[0]?.node;
  } catch {
    def = undefined;
  }
  if (def) {
    const statement = def.kind() === "import_statement" ? def : def.ancestors().find((a) => a.kind() === "import_statement");
    if (!statement) return null;
    const module = stringValue(statement.field("source"));
    // The engine may stop at the local import when it didn't cross the file
    // boundary. A non-Next import statement is not proof about a re-export.
    if (!module || !isNextModule(module)) return unknownBinding(identifier);
    const name = importedNames(statement, module).find((i) => i.localNode.text() === (def!.kind() === "identifier" ? def!.text() : identifier.text()))
      ?? importedNames(statement, module).find((i) => i.local === identifier.text());
    return name ? { module, imported: name.imported } : unknownBinding(identifier);
  }
  return unknownBinding(identifier);
}

/** Whether `node` (a call's callee, a JSX tag) is `imported` of `module`. */
export function isNextApi(node: SgNode | null | undefined, module: string | readonly string[], imported: string): boolean {
  if (!node) return false;
  const found = nextImportOf(node);
  const modules = typeof module === "string" ? [module] : module;
  return !!found && found.kind !== "unknown" && modules.includes(found.module) && found.imported === imported;
}


/** One export of a module. */
export interface ModuleExport {
  /** The exported name, `default` for the default export. */
  name: string;
  /** The export statement. */
  node: SgNode;
  /** What is exported: a function, a class, a variable's value, an expression; null for a re-export. */
  valueNode: SgNode | null;
  /** The function, when what is exported is one (directly or as a `const`'s value). */
  functionNode: SgNode | null;
  /** The declared name node, when there is one. */
  nameNode: SgNode | null;
  /** `export { x } from "./y"` and `export * from`: the module it comes from. */
  from: string | null;
}

const FUNCTION_KINDS = new Set([
  "function_declaration",
  "function_expression",
  "arrow_function",
  "generator_function_declaration",
  "function",
]);

export function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && FUNCTION_KINDS.has(String(node.kind()));
}

/** The function a value is, looking through `as`, `satisfies` and parentheses. */
function functionIn(node: SgNode | null): SgNode | null {
  let current = node;
  while (current && ["parenthesized_expression", "as_expression", "satisfies_expression"].includes(String(current.kind()))) {
    current = current.child(current.kind() === "parenthesized_expression" ? 1 : 0);
  }
  return current && isFunction(current) ? current : null;
}

/** The top-level declaration of `name` in the file (function, class or const), or null. */
export function localDeclaration(root: SgNode, name: string): { valueNode: SgNode; nameNode: SgNode } | null {
  for (const child of root.children()) {
    const decl = child.kind() === "export_statement" ? child.field("declaration") : child;
    if (!decl) continue;
    if (["function_declaration", "class_declaration", "generator_function_declaration"].includes(String(decl.kind()))
      && decl.field("name")?.text() === name) {
      return { valueNode: decl, nameNode: decl.field("name")! };
    }
    if (decl.kind() === "lexical_declaration" || decl.kind() === "variable_declaration") {
      for (const declarator of decl.findAll({ rule: { kind: "variable_declarator" } })) {
        if (declarator.field("name")?.text() === name && declarator.field("value")) {
          return { valueNode: declarator.field("value")!, nameNode: declarator.field("name")! };
        }
      }
    }
  }
  return null;
}

/** Every export of the file `node` is in. */
export function findExports(node: SgNode, options: { runtimeOnly?: boolean } = {}): ModuleExport[] {
  const root = node.getRoot().root();
  const out: ModuleExport[] = [];
  for (const statement of root.children()) {
    if (statement.kind() !== "export_statement") continue;
    if (options.runtimeOnly && statement.children().some(child => child.kind() === "type")) continue;
    const from = stringValue(statement.field("source"));
    const isDefault = statement.children().some((c) => c.kind() === "default");
    const decl = statement.field("declaration");
    const value = statement.field("value");
    if (isDefault) {
      const target = decl ?? value;
      let valueNode = target;
      let nameNode = decl?.field("name") ?? null;
      if (target?.kind() === "identifier") {
        const local = localDeclaration(root, target.text());
        valueNode = local?.valueNode ?? target;
        nameNode = local?.nameNode ?? target;
      }
      out.push({ name: "default", node: statement, valueNode, functionNode: functionIn(valueNode), nameNode, from });
      continue;
    }
    if (decl) {
      if (decl.kind() === "lexical_declaration" || decl.kind() === "variable_declaration") {
        for (const declarator of decl.children().filter(node => node.kind() === "variable_declarator")) {
          const name = declarator.field("name");
          if (!name) continue;
          if (name.kind() !== "identifier") {
            // The initializer is the entire object/array, not an individual binding.
            for (const bound of bindingNodes(name)) {
              out.push({ name: bound.text(), node: statement, valueNode: null, functionNode: null, nameNode: bound, from });
            }
            continue;
          }
          const valueNode = declarator.field("value");
          out.push({ name: name.text(), node: statement, valueNode, functionNode: functionIn(valueNode), nameNode: name, from });
        }
      } else {
        const name = decl.field("name");
        if (name) out.push({ name: name.text(), node: statement, valueNode: decl, functionNode: functionIn(decl), nameNode: name, from });
      }
      continue;
    }
    for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
      if (options.runtimeOnly && spec.children().some(child => child.kind() === "type")) continue;
      const local = spec.field("name")!;
      const exported = spec.field("alias") ?? local;
      const decl2 = from ? null : localDeclaration(root, local.text());
      out.push({
        name: exported.text(),
        node: statement,
        valueNode: decl2?.valueNode ?? null,
        functionNode: functionIn(decl2?.valueNode ?? null),
        nameNode: decl2?.nameNode ?? local,
        from,
      });
    }
  }
  return out;
}

function bindingNodes(pattern: SgNode): SgNode[] {
  switch (pattern.kind()) {
    case "identifier":
    case "shorthand_property_identifier_pattern":
      return [pattern];
    case "object_pattern":
    case "array_pattern":
    case "rest_pattern":
      return pattern.children().flatMap(bindingNodes);
    case "pair_pattern": {
      const value = pattern.field("value");
      return value ? bindingNodes(value) : [];
    }
    case "assignment_pattern":
    case "object_assignment_pattern": {
      const left = pattern.field("left");
      return left ? bindingNodes(left) : [];
    }
    default:
      return [];
  }
}

/** The directive strings at the top of a file or function body (`"use client"`, `"use server"`, `"use cache"`). */
export function directivesOf(node: SgNode): { node: SgNode; value: string }[] {
  const body = node.kind() === "program" ? node : isFunction(node) ? node.field("body") : null;
  if (!body || body.kind() !== (node.kind() === "program" ? "program" : "statement_block")) return [];
  const out: { node: SgNode; value: string }[] = [];
  for (const child of body.children()) {
    if (child.kind() === "comment" || child.kind() === "{" || child.kind() === "hash_bang_line") continue;
    if (child.kind() !== "expression_statement") break;
    const str = child.child(0);
    const value = stringValue(str);
    if (str?.kind() !== "string" || value === null) break;
    out.push({ node: child, value });
  }
  return out;
}

export function hasDirective(node: SgNode, value: string): boolean {
  return directivesOf(node).some((d) => d.value === value);
}

/** The function `node` is inside (itself when it is one), or null at the top level. */
export function enclosingFunction(node: SgNode): SgNode | null {
  if (isFunction(node)) return node;
  return node.ancestors().find((a) => isFunction(a) || a.kind() === "method_definition") ?? null;
}
