// Which identifiers are Sinon's: the module (default or namespace import,
// `const sinon = require("sinon")`) and its named exports (`stub`, `spy`,
// `createSandbox`...), through imports and requires. A local that shadows a
// name is never Sinon's.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { callArgs, contains, named, stringValue, topLevel, unwrap } from "./ast.ts";

export const MODULE = "sinon";

/** One binding of Sinon: a named export, or the module itself (`sinon`). */
export interface Import {
  /** The export's name, or `sinon` for the module (the default sandbox). */
  name: string;
  local: string;
  kind: "import" | "require";
  specifierNode: SgNode;
  localNode: SgNode;
  statementNode: SgNode;
  typeOnly: boolean;
}

/** Sinon bindings the model doesn't follow by name. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "side-effect" | "require" | "dynamic-import";
}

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
  const add = (name: string, local: SgNode, specifierNode: SgNode, statementNode: SgNode, kind: Import["kind"], typeOnly = false) =>
    out.push({ name, local: local.text(), kind, specifierNode, localNode: local, statementNode, typeOnly });
  for (const statement of importStatements(node)) {
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    for (const part of named(clause)) {
      if (part.kind() === "identifier") add("sinon", part, part, statement, "import", typeStatement);
      else if (part.kind() === "namespace_import" && named(part)[0]) add("sinon", named(part)[0], part, statement, "import", typeStatement);
    }
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (name && local) add(name.text(), local, spec, statement, "import", typeStatement || spec.children().some((c) => c.kind() === "type"));
    }
  }
  for (const { statement, declarator } of declarators(node)) {
    const value = unwrap(declarator.field("value"));
    const pattern = declarator.field("name");
    if (!pattern) continue;
    if (isRequireOf(value, MODULE)) {
      if (pattern.kind() === "identifier") add("sinon", pattern, declarator, statement, "require");
      else if (pattern.kind() === "object_pattern")
        for (const p of named(pattern)) {
          if (p.kind() === "shorthand_property_identifier_pattern") add(p.text(), p, p, statement, "require");
          else if (p.kind() === "pair_pattern" && p.field("value")?.kind() === "identifier") add(p.field("key")?.text() ?? "", p.field("value")!, p, statement, "require");
        }
    } else if (value?.kind() === "member_expression" && isRequireOf(value.field("object"), MODULE) && pattern.kind() === "identifier") {
      add(value.field("property")?.text() ?? "", pattern, declarator, statement, "require");
    }
  }
  return out;
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  for (const statement of importStatements(node)) if (!named(statement).some((c) => c.kind() === "import_clause")) out.push({ node: statement, kind: "side-effect" });
  const bound = declarators(node).map((d) => d.declarator);
  for (const call of node.getRoot().root().findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const kind = fn?.text() === "require" ? "require" : fn?.kind() === "import" ? "dynamic-import" : null;
    if (!kind || stringValue(callArgs(call)[0]) !== MODULE) continue;
    if (kind === "require" && bound.some((d) => contains(d, call) && followed(d))) continue;
    out.push({ node: call, kind });
  }
  return out;
}

function followed(declarator: SgNode): boolean {
  const value = unwrap(declarator.field("value"));
  const pattern = declarator.field("name");
  if (isRequireOf(value, MODULE)) return pattern?.kind() === "identifier" || pattern?.kind() === "object_pattern";
  return value?.kind() === "member_expression" && isRequireOf(value.field("object"), MODULE) && pattern?.kind() === "identifier";
}

/** The declaration an identifier refers to in its file, or null for a global. */
export function definitionOf(identifier: SgNode): SgNode | null {
  return symbols("tsx").definition.get(identifier)?.[0]?.node ?? null;
}

/** Where an identifier's binding is declared, as a position: the same for every reference to one binding. */
export function bindingKey(identifier: SgNode): number {
  return (definitionOf(identifier) ?? identifier).range().start.index;
}

/** The Sinon export (or `sinon`) an identifier refers to, or null. */
export function exportOf(identifier: SgNode | null | undefined, imports: Import[]): string | null {
  const id = unwrap(identifier);
  if (!id || id.kind() !== "identifier") return null;
  const declaration = definitionOf(id);
  if (!declaration) return null;
  const binding = imports.find((b) => b.local === id.text() && contains(b.statementNode, declaration));
  return binding && !binding.typeOnly ? binding.name : null;
}
