// What a name in a script refers to: Vue 3's exports, through the script's
// own imports. Blocks parsed from a .vue file have no file for symbols() to
// analyze, so imports are read from the script itself, for .js files too.

import type { SgNode } from "codemod/ast-grep";

import { blockOf, lineOf } from "./sfc.ts";

/** The modules that serve Vue 3. */
export const VUE_MODULES = ["vue"];

/**
 * A Vue export a name refers to, as a path: `createApp`, `ref`,
 * `defineComponent`. Through a namespace import (`import * as Vue`),
 * `Vue.ref` gives `ref`.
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
  const block = blockOf(node);
  if (block) return `${block.file || "the text"}:${lineOf(block.fileText, block.start) + node.range().start.line}`;
  return `${node.getRoot().relativeFilename() || "the text"}:${node.range().start.line + 1}`;
}

interface Imports {
  /** Local name to export path (`Vue`, `ref`, `*`). */
  byLocal: Map<string, ApiPath>;
}

const importCache = new Map<string, Imports>();

/** The Vue imports of the script `node` is in. */
export function importsOf(node: SgNode): Imports {
  const program = node.getRoot().root();
  const source = program.getRoot().source();
  const key = `${program.getRoot().filename()}\0${source}`;
  const cached = importCache.get(key);
  if (cached) return cached;
  if (importCache.size > 500) importCache.clear();
  const byLocal = new Map<string, ApiPath>();
  for (const statement of program.children()) {
    if (statement.is("import_statement")) {
      const module = unquote(statement.field("source")?.text() ?? "");
      if (!VUE_MODULES.includes(module)) continue;
      if (statement.text().startsWith("import type")) continue;
      const clause = statement.children().find((c) => c.is("import_clause"));
      for (const part of namedChildren(clause)) {
        if (part.is("identifier")) byLocal.set(part.text(), "Vue");
        else if (part.is("namespace_import")) {
          const name = namedChildren(part)[0];
          if (name) byLocal.set(name.text(), "*");
        } else if (part.is("named_imports")) {
          for (const spec of namedChildren(part)) {
            if (!spec.is("import_specifier")) continue;
            if (spec.text().startsWith("type ")) continue;
            const imported = spec.field("name")?.text() ?? "";
            const local = spec.field("alias")?.text() ?? imported;
            byLocal.set(local, imported === "default" ? "Vue" : imported);
          }
        }
      }
    }
    // const Vue = require("vue"); const { ref } = require("vue")
    if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
      for (const declarator of namedChildren(statement)) {
        if (!declarator.is("variable_declarator")) continue;
        const value = strip(declarator.field("value"));
        if (!isRequireOfVue(value)) continue;
        const name = declarator.field("name");
        if (name?.is("identifier")) byLocal.set(name.text(), "Vue");
        else if (name?.is("object_pattern")) {
          for (const prop of namedChildren(name)) {
            if (prop.is("shorthand_property_identifier_pattern")) byLocal.set(prop.text(), prop.text());
            else if (prop.is("pair_pattern")) {
              const key = prop.field("key")?.text();
              const local = prop.field("value");
              if (key && local?.is("identifier")) byLocal.set(local.text(), key === "default" ? "Vue" : key);
            }
          }
        }
      }
    }
  }
  const imports = { byLocal };
  importCache.set(key, imports);
  return imports;
}

function isRequireOfVue(value: SgNode | null): boolean {
  if (!value) return false;
  // require("vue").default
  if (value.is("member_expression") && value.field("property")?.text() === "default") return isRequireOfVue(strip(value.field("object")));
  if (!value.is("call_expression") || value.field("function")?.text() !== "require") return false;
  const arg = namedChildren(value.field("arguments"))[0];
  return !!arg && VUE_MODULES.includes(unquote(arg.text()));
}

/**
 * The Vue export `expr` refers to: an identifier bound to a Vue import (not
 * shadowed by a local of the same name), or a member path off one
 * (`Vue.config.productionTip`, `Vue.prototype`). Null for anything else.
 */
export function apiOf(expr: SgNode | null | undefined): ApiPath | null {
  const node = strip(expr);
  if (!node) return null;
  if (node.is("member_expression")) {
    const object = apiOf(node.field("object"));
    const property = node.field("property")?.text();
    if (!object || !property) return null;
    if (object === "*") return property === "default" ? "Vue" : property;
    return `${object}.${property}`;
  }
  if (node.is("subscript_expression")) {
    const object = apiOf(node.field("object"));
    const index = node.field("index");
    if (!object || !index?.is("string")) return null;
    return object === "*" ? unquote(index.text()) : `${object}.${unquote(index.text())}`;
  }
  if (!node.is("identifier")) return null;
  const name = node.text();
  const path = importsOf(node).byLocal.get(name);
  if (!path) return null;
  if (isShadowed(node, name)) return null;
  return path;
}

/** Whether a local declaration between `node` and the module scope hides `name`. */
export function isShadowed(node: SgNode, name: string): boolean {
  for (const scope of node.ancestors()) {
    if (scope.is("program")) return false;
    if (
      scope.is("function_declaration") ||
      scope.is("function_expression") ||
      scope.is("function") ||
      scope.is("arrow_function") ||
      scope.is("method_definition")
    ) {
      const params = scope.field("parameters") ?? scope.field("parameter");
      if (params && declares(params, name)) return true;
    }
    if (scope.is("statement_block") || scope.is("program")) {
      for (const statement of namedChildren(scope)) {
        if ((statement.is("lexical_declaration") || statement.is("variable_declaration")) && declares(statement, name, true)) return true;
        if ((statement.is("function_declaration") || statement.is("class_declaration")) && statement.field("name")?.text() === name) return true;
      }
    }
  }
  return false;
}

function declares(node: SgNode, name: string, declaratorsOnly = false): boolean {
  if (declaratorsOnly) {
    return namedChildren(node).some((d) => d.is("variable_declarator") && patternDeclares(d.field("name"), name));
  }
  return patternDeclares(node, name);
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

/** Calls in `root` whose callee is the Vue export `path` (`defineComponent`, `Vue.extend`). */
export function findCallsTo(root: SgNode, paths: readonly string[]): SgNode[] {
  return root
    .findAll({ rule: { kind: "call_expression" } })
    .filter((call) => {
      const api = apiOf(call.field("function"));
      return api !== null && paths.includes(api);
    });
}

/** A property's key as a string: `name`, `"name"`, `[NAME]` gives `[NAME]`. */
export function keyName(pair: SgNode): string | null {
  const key = pair.field("key") ?? pair.field("name");
  if (!key) return pair.is("shorthand_property_identifier") ? pair.text() : null;
  if (key.is("property_identifier") || key.is("identifier")) return key.text();
  if (key.is("string")) return unquote(key.text());
  if (key.is("computed_property_name")) return key.text();
  return key.text();
}

/** An object literal's entries: pairs, methods and shorthand properties (spreads left out). */
export function entriesOf(object: SgNode | null): SgNode[] {
  if (!object?.is("object")) return [];
  return namedChildren(object).filter(
    (c) => c.is("pair") || c.is("method_definition") || c.is("shorthand_property_identifier"),
  );
}

/** An entry's value: a pair's value, a method itself, a shorthand's identifier. */
export function valueOf(entry: SgNode): SgNode | null {
  if (entry.is("pair")) return entry.field("value");
  return entry;
}

/** The function a value is, if any: a method, a function expression or an arrow. */
export function functionOf(value: SgNode | null): SgNode | null {
  const node = strip(value);
  if (!node) return null;
  if (node.is("method_definition") || node.is("function_expression") || node.is("function") || node.is("arrow_function")) return node;
  return null;
}

/** What a function returns when it returns one object: `data() { return {...} }`, `() => ({...})`. */
export function returnedObject(fn: SgNode | null): SgNode | null {
  if (!fn) return null;
  const body = fn.field("body");
  if (!body) return null;
  if (!body.is("statement_block")) {
    const value = strip(body);
    return value?.is("object") ? value : null;
  }
  const returns = body.findAll({ rule: { kind: "return_statement" } }).filter((r) => ownFunction(r) === fn.id());
  if (returns.length !== 1) return null;
  const value = strip(namedChildren(returns[0])[0]);
  return value?.is("object") ? value : null;
}

/** The id of the function a node is directly in. */
export function ownFunction(node: SgNode): number | null {
  for (const a of node.ancestors()) {
    if (a.is("method_definition") || a.is("function_expression") || a.is("function") || a.is("function_declaration") || a.is("arrow_function")) {
      return a.id();
    }
  }
  return null;
}

/** The nearest function `node` is in whose `this` is not inherited (arrows inherit). */
export function thisOwner(node: SgNode): SgNode | null {
  for (const a of node.ancestors()) {
    if (a.is("method_definition") || a.is("function_expression") || a.is("function") || a.is("function_declaration")) return a;
  }
  return null;
}

/** Whether `expr` is an app: `createApp(...)`, a chain on one (`.use(x)`), or a const holding one. */
export function isAppExpression(expr: SgNode | null | undefined, depth = 0): boolean {
  const node = strip(expr);
  if (!node || depth > 20) return false;
  if (node.is("call_expression")) {
    const api = apiOf(node.field("function"));
    if (api === "createApp" || api === "createSSRApp") return true;
    const callee = strip(node.field("function"));
    if (callee?.is("member_expression") && ["use", "component", "directive", "mixin", "provide"].includes(callee.field("property")?.text() ?? "")) {
      return isAppExpression(callee.field("object"), depth + 1);
    }
    return false;
  }
  if (node.is("identifier")) {
    const name = node.text();
    const program = node.getRoot().root();
    return program
      .findAll({ rule: { kind: "variable_declarator" } })
      .some((d) => d.field("name")?.text() === name && isAppExpression(d.field("value"), depth + 1));
  }
  return false;
}
