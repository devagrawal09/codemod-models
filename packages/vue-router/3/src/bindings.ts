// What a name in a script refers to: Vue Router 3's exports, through the
// script's own imports. Blocks parsed from a .vue file have no file for
// symbols() to analyze, so imports are read from the script itself, for .js
// files too.

import type { SgNode } from "codemod/ast-grep";

import { blockOf, lineOf } from "./sfc.ts";

/** The module whose default export is the router class. */
export const ROUTER_MODULE = "vue-router";
/** The module of the Composition API helpers (3.6). */
export const COMPOSABLES_MODULE = "vue-router/composables";

/**
 * A Vue Router export a name refers to, as a path: `VueRouter` (the default
 * export, the router class), `VueRouter.START_LOCATION`, `useRouter`,
 * `RouteConfig` (a type), `*` (a namespace import).
 */
export type ApiPath = string;

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

/** Wrappers that don't change a value: `(x)`, `x as T`, `x!`. */
export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    if (
      current.is("parenthesized_expression") ||
      current.is("as_expression") ||
      current.is("satisfies_expression") ||
      current.is("non_null_expression")
    ) {
      current = namedChildren(current)[0] ?? null;
    } else return current;
  }
  return null;
}

/** `src/App.vue:12`, for error messages: a block's line is its line in the .vue file. */
export function at(node: SgNode): string {
  return `${fileOf(node) || "the text"}:${lineAt(node)}`;
}

/** The node's 1-based line in its file (a .vue file's, for a block's node). */
export function lineAt(node: SgNode): number {
  const block = blockOf(node);
  if (block) return lineOf(block.fileText, block.start) + node.range().start.line;
  return node.range().start.line + 1;
}

/** The node's file, relative to the target (the .vue file, for a block's node). */
export function fileOf(node: SgNode): string {
  const block = blockOf(node);
  if (block) return block.file;
  return node.getRoot().relativeFilename?.() ?? "";
}

/** A string literal's value (no substitutions), or null. */
export function stringValue(node: SgNode | null | undefined): string | null {
  const value = strip(node);
  if (!value) return null;
  if (value.is("string")) return unquote(value.text());
  if (value.is("template_string") && !value.find({ rule: { kind: "template_substitution" } })) return unquote(value.text());
  return null;
}

interface Imports {
  /** Local name to export path (`VueRouter`, `useRoute`, `*`). */
  byLocal: Map<string, ApiPath>;
  /** The import statements (and requires) of vue-router's modules. */
  statements: SgNode[];
}

const importCache = new Map<string, Imports>();

/** The Vue Router imports of the script `node` is in. */
export function importsOf(node: SgNode): Imports {
  const program = node.getRoot().root();
  const source = program.getRoot().source();
  const key = `${program.getRoot().filename()}\0${source}`;
  const cached = importCache.get(key);
  if (cached) return cached;
  if (importCache.size > 500) importCache.clear();
  const byLocal = new Map<string, ApiPath>();
  const statements: SgNode[] = [];
  for (const statement of program.children()) {
    if (statement.is("import_statement")) {
      const module = unquote(statement.field("source")?.text() ?? "");
      if (module !== ROUTER_MODULE && module !== COMPOSABLES_MODULE) continue;
      statements.push(statement);
      const clause = statement.children().find((c) => c.is("import_clause"));
      for (const part of namedChildren(clause)) {
        if (part.is("identifier")) {
          if (module === ROUTER_MODULE) byLocal.set(part.text(), "VueRouter");
        } else if (part.is("namespace_import")) {
          const name = namedChildren(part)[0];
          if (name && module === ROUTER_MODULE) byLocal.set(name.text(), "*");
          if (name && module === COMPOSABLES_MODULE) byLocal.set(name.text(), "composables.*");
        } else if (part.is("named_imports")) {
          for (const spec of namedChildren(part)) {
            if (!spec.is("import_specifier")) continue;
            const imported = spec.field("name")?.text() ?? "";
            const local = spec.field("alias")?.text() ?? imported;
            byLocal.set(local, imported === "default" ? "VueRouter" : imported);
          }
        }
      }
    }
    // const VueRouter = require("vue-router"); const { useRoute } = require("vue-router/composables")
    if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
      for (const declarator of namedChildren(statement)) {
        if (!declarator.is("variable_declarator")) continue;
        const module = requiredModule(strip(declarator.field("value")));
        if (!module) continue;
        statements.push(statement);
        const name = declarator.field("name");
        if (name?.is("identifier")) byLocal.set(name.text(), module === ROUTER_MODULE ? "VueRouter" : "composables.*");
        else if (name?.is("object_pattern")) {
          for (const prop of namedChildren(name)) {
            if (prop.is("shorthand_property_identifier_pattern")) byLocal.set(prop.text(), prop.text());
            else if (prop.is("pair_pattern")) {
              const key = prop.field("key")?.text();
              const local = prop.field("value");
              if (key && local?.is("identifier")) byLocal.set(local.text(), key === "default" ? "VueRouter" : key);
            }
          }
        }
      }
    }
  }
  const imports = { byLocal, statements };
  importCache.set(key, imports);
  return imports;
}

function requiredModule(value: SgNode | null): string | null {
  if (!value) return null;
  // require("vue-router").default
  if (value.is("member_expression") && value.field("property")?.text() === "default") return requiredModule(strip(value.field("object")));
  if (!value.is("call_expression") || value.field("function")?.text() !== "require") return null;
  const module = stringValue(namedChildren(value.field("arguments"))[0]);
  return module === ROUTER_MODULE || module === COMPOSABLES_MODULE ? module : null;
}

/**
 * The Vue Router export `expr` refers to: an identifier bound to a Vue
 * Router import (not shadowed by a local of the same name), or a member path
 * off one (`VueRouter.START_LOCATION`). Type names count too
 * (`RouteConfig`). Null for anything else.
 */
export function apiOf(expr: SgNode | null | undefined): ApiPath | null {
  const node = strip(expr);
  if (!node) return null;
  if (node.is("member_expression") || node.is("nested_type_identifier")) {
    const object = apiOf(node.field("object") ?? node.field("module") ?? namedChildren(node)[0]);
    const property = (node.field("property") ?? node.field("name") ?? namedChildren(node)[1])?.text();
    if (!object || !property) return null;
    if (object === "*") return property === "default" ? "VueRouter" : property;
    if (object === "composables.*") return property;
    return `${object}.${property}`;
  }
  if (!node.is("identifier") && !node.is("type_identifier")) return null;
  const name = node.text();
  const path = importsOf(node).byLocal.get(name);
  if (!path) return null;
  if (node.is("identifier") && isShadowed(node, name)) return null;
  return path;
}

/** Whether a local declaration between `node` and the module scope hides `name`. */
export function isShadowed(node: SgNode, name: string): boolean {
  for (const scope of node.ancestors()) {
    if (scope.is("program")) return false;
    if (isFunction(scope)) {
      const params = scope.field("parameters") ?? scope.field("parameter");
      if (params && patternDeclares(params, name)) return true;
    }
    if (scope.is("statement_block")) {
      for (const statement of namedChildren(scope)) {
        if ((statement.is("lexical_declaration") || statement.is("variable_declaration")) && declares(statement, name)) return true;
        if ((statement.is("function_declaration") || statement.is("class_declaration")) && statement.field("name")?.text() === name) return true;
      }
    }
  }
  return false;
}

function declares(statement: SgNode, name: string): boolean {
  return namedChildren(statement).some((d) => d.is("variable_declarator") && patternDeclares(d.field("name"), name));
}

function patternDeclares(pattern: SgNode | null, name: string): boolean {
  if (!pattern) return false;
  if (pattern.is("identifier") || pattern.is("shorthand_property_identifier_pattern")) return pattern.text() === name;
  if (pattern.is("pair_pattern")) return patternDeclares(pattern.field("value"), name);
  if (pattern.is("assignment_pattern") || pattern.is("object_assignment_pattern")) {
    return patternDeclares(pattern.field("left") ?? namedChildren(pattern)[0], name);
  }
  if (pattern.is("required_parameter") || pattern.is("optional_parameter")) {
    return patternDeclares(pattern.field("pattern") ?? namedChildren(pattern)[0], name);
  }
  return namedChildren(pattern).some((child) => patternDeclares(child, name));
}

export function isFunction(node: SgNode): boolean {
  return (
    node.is("function_declaration") ||
    node.is("function_expression") ||
    node.is("function") ||
    node.is("arrow_function") ||
    node.is("method_definition") ||
    node.is("generator_function") ||
    node.is("generator_function_declaration")
  );
}

/** The function a value is, if any: a method, a function expression or an arrow. */
export function functionOf(value: SgNode | null | undefined): SgNode | null {
  const node = strip(value);
  return node && isFunction(node) ? node : null;
}

/** A function's parameters, as nodes (`(to, from, next)`). */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  return namedChildren(fn.field("parameters"));
}

/** A parameter's bound name, or null for a pattern. */
export function paramName(param: SgNode | undefined): string | null {
  if (!param) return null;
  if (param.is("identifier")) return param.text();
  if (param.is("required_parameter") || param.is("optional_parameter")) {
    const pattern = param.field("pattern") ?? namedChildren(param)[0];
    return pattern?.is("identifier") ? pattern.text() : null;
  }
  if (param.is("assignment_pattern")) return paramName(param.field("left") ?? undefined);
  return null;
}

/** A property's key as a string: `name`, `"name"`; `[NAME]` gives `[NAME]`. */
export function keyName(entry: SgNode): string | null {
  if (entry.is("shorthand_property_identifier")) return entry.text();
  const key = entry.field("key") ?? entry.field("name");
  if (!key) return null;
  if (key.is("string")) return unquote(key.text());
  return key.text();
}

/** An object literal's entries: pairs, methods and shorthand properties (spreads left out). */
export function entriesOf(object: SgNode | null | undefined): SgNode[] {
  if (!object?.is("object")) return [];
  return namedChildren(object).filter((c) => c.is("pair") || c.is("method_definition") || c.is("shorthand_property_identifier"));
}

/** The entry named `key` in an object literal, or null. */
export function entryOf(object: SgNode | null | undefined, key: string): SgNode | null {
  return entriesOf(object).find((e) => keyName(e) === key) ?? null;
}

/** An entry's value: a pair's value, a method itself, a shorthand's identifier. */
export function valueOf(entry: SgNode | null | undefined): SgNode | null {
  if (!entry) return null;
  if (entry.is("pair")) return entry.field("value");
  return entry;
}

/** Whether an object literal spreads another object in (`{ ...base }`). */
export function hasSpread(object: SgNode | null | undefined): boolean {
  return namedChildren(object).some((c) => c.is("spread_element"));
}

/** The nearest function `node` is in whose `this` is not inherited (arrows inherit). */
export function thisOwner(node: SgNode): SgNode | null {
  for (const a of node.ancestors()) {
    if (isFunction(a) && !a.is("arrow_function")) return a;
  }
  return null;
}

/**
 * The object literal an identifier is initialized with in the same file
 * (`const options = { ... }`), when nothing reassigns it. Null otherwise.
 */
export function localObject(identifier: SgNode | null | undefined, kind = "object"): SgNode | null {
  const node = strip(identifier);
  if (!node?.is("identifier") && !node?.is("shorthand_property_identifier")) return null;
  const name = node.text();
  const program = node.getRoot().root();
  const declarators = program
    .findAll({ rule: { kind: "variable_declarator", has: { field: "name", kind: "identifier", regex: `^${name.replace(/\$/g, "\\$")}$` } } })
    .filter((d) => d.field("name")?.text() === name);
  if (declarators.length !== 1) return null;
  const value = strip(declarators[0].field("value"));
  if (!value?.is(kind)) return null;
  const reassigned = program
    .findAll({ rule: { kind: "assignment_expression" } })
    .some((a) => a.field("left")?.text() === name);
  return reassigned ? null : value;
}

/** `findAll` for kinds a grammar may not have (`satisfies_expression` isn't JavaScript's): none, then. */
export function findAllKinds(node: SgNode, kinds: readonly string[]): SgNode[] {
  const out: SgNode[] = [];
  for (const kind of kinds) {
    try {
      out.push(...node.findAll({ rule: { kind } }));
    } catch {
      // The grammar has no such kind.
    }
  }
  return out.sort((a, b) => a.range().start.index - b.range().start.index);
}
