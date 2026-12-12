// Which identifiers are Chai's: named imports and requires of `chai`, the
// module itself (default, namespace, `const chai = require("chai")`), members
// read off it (`const expect = chai.expect`, `const should = chai.should()`),
// and the globals `chai/register-*` installs. A local that shadows a name is
// never Chai's.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { callArgs, contains, named, stringValue, topLevel, unwrap } from "./ast.ts";

export const MODULE = "chai";

/** `chai`'s exports. */
export const EXPORTS = new Set(["expect", "assert", "should", "use", "config", "Assertion", "AssertionError", "util"]);

/** One binding of Chai: a named export (`expect`, `assert`, `should`, `use`...) or the module itself (`chai`). */
export interface Import {
  /** The export's name, or `chai` for the module. `should` is the object `chai.should()` returns. */
  name: string;
  /** The local binding. */
  local: string;
  /** `import`, `require`, or `member`: read off a module binding (`chai.expect`, `chai.should()`). */
  kind: "import" | "require" | "member";
  /** The import specifier or clause part, the destructuring property, or the declarator. */
  specifierNode: SgNode;
  localNode: SgNode;
  /** The import statement or variable declaration. */
  statementNode: SgNode;
  typeOnly: boolean;
}

/** Chai bindings the model doesn't follow by name. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "side-effect" | "require" | "dynamic-import" | "deep-import";
  /** The module: `chai`, `chai/register-should`. */
  module: string;
}

/** The `chai/register-*` modules and the global each installs. */
export const REGISTER: Record<string, string> = { "chai/register-expect": "expect", "chai/register-assert": "assert", "chai/register-should": "should" };

/** The `chai` import statements of `node`'s file. */
export function importStatements(node: SgNode): SgNode[] {
  return topLevel(node).filter((s) => s.kind() === "import_statement" && stringValue(s.field("source")) === MODULE);
}

export function isRequireOf(node: SgNode | null | undefined, module: string): boolean {
  const n = unwrap(node);
  return n?.kind() === "call_expression" && n.field("function")?.text() === "require" && callArgs(n).length === 1 && stringValue(callArgs(n)[0]) === module;
}

function declarators(node: SgNode): { statement: SgNode; declarator: SgNode }[] {
  return topLevel(node)
    .filter((s) => s.kind() === "lexical_declaration" || s.kind() === "variable_declaration")
    .flatMap((statement) => named(statement).filter((d) => d.kind() === "variable_declarator").map((declarator) => ({ statement, declarator })));
}

export function findImportsIn(node: SgNode): Import[] {
  const out: Import[] = [];
  for (const statement of importStatements(node)) {
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    for (const part of named(clause)) {
      if (part.kind() === "identifier") out.push({ name: "chai", local: part.text(), kind: "import", specifierNode: part, localNode: part, statementNode: statement, typeOnly: typeStatement });
      else if (part.kind() === "namespace_import") {
        const id = named(part)[0];
        if (id) out.push({ name: "chai", local: id.text(), kind: "import", specifierNode: part, localNode: id, statementNode: statement, typeOnly: typeStatement });
      }
    }
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (!name || !local) continue;
      out.push({ name: name.text(), local: local.text(), kind: "import", specifierNode: spec, localNode: local, statementNode: statement, typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type") });
    }
  }
  const decls = declarators(node);
  const add = (name: string, local: SgNode, specifierNode: SgNode, statementNode: SgNode, kind: Import["kind"]) =>
    out.push({ name, local: local.text(), kind, specifierNode, localNode: local, statementNode, typeOnly: false });
  const destructure = (pattern: SgNode, statement: SgNode, kind: Import["kind"]) => {
    for (const p of named(pattern)) {
      if (p.kind() === "shorthand_property_identifier_pattern") add(p.text(), p, p, statement, kind);
      else if (p.kind() === "pair_pattern" && p.field("value")?.kind() === "identifier") add(p.field("key")?.text() ?? "", p.field("value")!, p, statement, kind);
    }
  };
  // require("chai") and require("chai").x
  for (const { statement, declarator } of decls) {
    const value = unwrap(declarator.field("value"));
    const pattern = declarator.field("name");
    if (!pattern) continue;
    if (isRequireOf(value, MODULE)) {
      if (pattern.kind() === "identifier") add("chai", pattern, declarator, statement, "require");
      else if (pattern.kind() === "object_pattern") destructure(pattern, statement, "require");
    } else if (value?.kind() === "member_expression" && isRequireOf(value.field("object"), MODULE) && pattern.kind() === "identifier") {
      add(value.field("property")?.text() ?? "", pattern, declarator, statement, "require");
    } else if (value?.kind() === "call_expression" && pattern.kind() === "identifier") {
      // require("chai").should()
      const fn = unwrap(value.field("function"));
      if (fn?.kind() === "member_expression" && fn.field("property")?.text() === "should" && isRequireOf(fn.field("object"), MODULE)) add("should", pattern, declarator, statement, "require");
    }
  }
  // Members of a module binding: chai.expect, chai.should(), const { expect } = chai.
  const modules = out.filter((i) => i.name === "chai");
  const isModule = (n: SgNode | null | undefined) => {
    const id = unwrap(n);
    return id?.kind() === "identifier" && modules.some((m) => m.local === id.text()) && bindingOf(id, modules)?.name === "chai";
  };
  for (const { statement, declarator } of decls) {
    const value = unwrap(declarator.field("value"));
    const pattern = declarator.field("name");
    if (!value || !pattern) continue;
    if (pattern.kind() === "identifier" && value.kind() === "member_expression" && isModule(value.field("object"))) add(value.field("property")?.text() ?? "", pattern, declarator, statement, "member");
    else if (pattern.kind() === "identifier" && value.kind() === "call_expression") {
      const fn = unwrap(value.field("function"));
      if (fn?.kind() === "member_expression" && fn.field("property")?.text() === "should" && isModule(fn.field("object"))) add("should", pattern, declarator, statement, "member");
    } else if (pattern.kind() === "object_pattern" && isModule(value)) destructure(pattern, statement, "member");
  }
  return out;
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  for (const statement of topLevel(node).filter((s) => s.kind() === "import_statement")) {
    const module = stringValue(statement.field("source"));
    if (!module || (module !== MODULE && !module.startsWith(MODULE + "/"))) continue;
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (module !== MODULE) out.push({ node: statement, kind: clause ? "deep-import" : "side-effect", module });
    else if (!clause) out.push({ node: statement, kind: "side-effect", module });
  }
  const bound = declarators(node).map((d) => d.declarator);
  for (const call of node.getRoot().root().findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const kind = fn?.text() === "require" ? "require" : fn?.kind() === "import" ? "dynamic-import" : null;
    const module = stringValue(callArgs(call)[0]);
    if (!kind || !module || (module !== MODULE && !module.startsWith(MODULE + "/"))) continue;
    if (kind === "require" && module === MODULE && bound.some((d) => contains(d, call) && boundRequire(d))) continue;
    out.push({ node: call, kind: module !== MODULE && kind === "require" ? "deep-import" : kind, module });
  }
  return out;
}

/** Whether a declarator's require of `chai` is one findImports follows. */
function boundRequire(declarator: SgNode): boolean {
  const value = unwrap(declarator.field("value"));
  const pattern = declarator.field("name");
  if (isRequireOf(value, MODULE)) return pattern?.kind() === "identifier" || pattern?.kind() === "object_pattern";
  if (value?.kind() === "member_expression" && isRequireOf(value.field("object"), MODULE)) return pattern?.kind() === "identifier";
  const fn = value?.kind() === "call_expression" ? unwrap(value.field("function")) : null;
  return fn?.kind() === "member_expression" && fn.field("property")?.text() === "should" && isRequireOf(fn.field("object"), MODULE) && pattern?.kind() === "identifier";
}

/** The globals the file's `chai/register-*` imports and requires install. */
export function registeredGlobals(node: SgNode): string[] {
  const out: string[] = [];
  for (const b of findOpaqueBindingsIn(node)) if (REGISTER[b.module] && b.kind !== "dynamic-import") out.push(REGISTER[b.module]);
  return out;
}

/** The declaration an identifier refers to in its file, or null for a global. */
export function definitionOf(identifier: SgNode): SgNode | null {
  return symbols("tsx").definition.get(identifier)?.[0]?.node ?? null;
}

/** The binding an identifier refers to: undefined for a global, null for some other local. */
export function bindingOf<T extends { local: string; statementNode: SgNode }>(identifier: SgNode, bindings: T[]): T | null | undefined {
  const declaration = definitionOf(identifier);
  if (!declaration) return undefined;
  return bindings.find((b) => b.local === identifier.text() && contains(b.statementNode, declaration)) ?? null;
}

/** The Chai export (or `chai`) an identifier refers to, or null. `globals` are names installed globally. */
export function exportOf(identifier: SgNode | null | undefined, imports: Import[], globals: ReadonlySet<string>): string | null {
  const id = unwrap(identifier);
  if (!id || id.kind() !== "identifier") return null;
  const binding = bindingOf(id, imports);
  if (binding === undefined) return globals.has(id.text()) ? id.text() : null;
  return binding && !binding.typeOnly ? binding.name : null;
}

/** The module an identifier's binding comes from (`import x from "m"`, `const x = require("m")`), or null. */
export function moduleOf(identifier: SgNode): string | null {
  const declaration = definitionOf(identifier);
  if (!declaration) return null;
  const statement = declaration.kind() === "import_statement" ? declaration : declaration.ancestors().find((a) => a.kind() === "import_statement");
  if (statement) return stringValue(statement.field("source"));
  const declarator = declaration.kind() === "variable_declarator" ? declaration : declaration.ancestors().find((a) => a.kind() === "variable_declarator");
  const value = unwrap(declarator?.field("value"));
  if (value?.kind() === "call_expression" && value.field("function")?.text() === "require") return stringValue(callArgs(value)[0]);
  return null;
}
