// Which identifiers are Testing Library's: imports and requires of
// `@testing-library/react` (which re-exports `@testing-library/dom`),
// `@testing-library/dom`, `@testing-library/user-event` and
// `@testing-library/jest-dom`. A local that shadows one is never theirs.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, same, stringValue, unwrap } from "./ast.ts";
import { definitionOf } from "./scope.ts";

export const REACT = "@testing-library/react";
export const DOM = "@testing-library/dom";
export const USER_EVENT = "@testing-library/user-event";
export const JEST_DOM = "@testing-library/jest-dom";

/** The modules the model reads: the React binding, the DOM library it re-exports, user-event, jest-dom and its entry points. */
export function isModule(module: string): boolean {
  return module === REACT || module === `${REACT}/pure` || module === DOM || module === USER_EVENT || module === JEST_DOM || module.startsWith(`${JEST_DOM}/`);
}

/** One binding of a Testing Library module in a file. */
export interface Import {
  /** The module: `@testing-library/react`, `@testing-library/user-event`. */
  module: string;
  /** The export: `render`, `screen`; `default` for a default import, `*` for a namespace import or a whole `require`. */
  name: string;
  /** The local binding. */
  local: string;
  localNode: SgNode;
  specifierNode: SgNode;
  /** The top-level statement holding it. */
  statementNode: SgNode;
  style: "import" | "require";
  typeOnly: boolean;
}

/** Whether `node` is `require("<module>")` of the global `require`. */
export function requiredModule(node: SgNode | null | undefined): string | null {
  const call = unwrap(node);
  if (call?.kind() !== "call_expression") return null;
  const fn = call.field("function");
  const args = callArgs(call);
  if (fn?.kind() !== "identifier" || fn.text() !== "require" || args.length !== 1 || definitionOf(fn)) return null;
  return stringValue(args[0]);
}

/** The Testing Library bindings an import or require statement makes; also side-effect imports (`import "@testing-library/jest-dom"`) with name `""`. */
export function bindingsOf(statement: SgNode): Import[] {
  const out: Import[] = [];
  if (statement.kind() === "import_statement") {
    const module = stringValue(statement.field("source"));
    if (module === null || !isModule(module)) return [];
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (!clause) return [{ module, name: "", local: "", localNode: statement, specifierNode: statement, statementNode: statement, style: "import", typeOnly: false }];
    for (const part of named(clause)) {
      if (part.kind() === "identifier")
        out.push({ module, name: "default", local: part.text(), localNode: part, specifierNode: part, statementNode: statement, style: "import", typeOnly: typeStatement });
      else if (part.kind() === "namespace_import") {
        const id = named(part).find((n) => n.kind() === "identifier");
        if (id) out.push({ module, name: "*", local: id.text(), localNode: id, specifierNode: part, statementNode: statement, style: "import", typeOnly: typeStatement });
      } else if (part.kind() === "named_imports")
        for (const spec of named(part)) {
          const name = spec.field("name");
          const local = spec.field("alias") ?? name;
          if (!name || !local) continue;
          out.push({
            module,
            name: stringValue(name) ?? name.text(),
            local: local.text(),
            localNode: local,
            specifierNode: spec,
            statementNode: statement,
            style: "import",
            typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type"),
          });
        }
    }
    return out;
  }
  if (statement.kind() === "expression_statement") {
    const module = requiredModule(named(statement)[0]);
    return module && isModule(module) ? [{ module, name: "", local: "", localNode: statement, specifierNode: statement, statementNode: statement, style: "require", typeOnly: false }] : [];
  }
  if (statement.kind() !== "lexical_declaration" && statement.kind() !== "variable_declaration") return [];
  for (const declarator of named(statement).filter((d) => d.kind() === "variable_declarator")) {
    const module = requiredModule(declarator.field("value"));
    if (module === null || !isModule(module)) continue;
    const pattern = declarator.field("name");
    if (pattern?.kind() === "identifier") {
      out.push({ module, name: "*", local: pattern.text(), localNode: pattern, specifierNode: pattern, statementNode: statement, style: "require", typeOnly: false });
      continue;
    }
    if (pattern?.kind() !== "object_pattern") continue;
    for (const part of named(pattern)) {
      if (part.kind() === "shorthand_property_identifier_pattern")
        out.push({ module, name: part.text(), local: part.text(), localNode: part, specifierNode: part, statementNode: statement, style: "require", typeOnly: false });
      else if (part.kind() === "pair_pattern") {
        const key = part.field("key");
        const value = part.field("value");
        const name = key?.kind() === "property_identifier" ? key.text() : stringValue(key);
        if (name && value?.kind() === "identifier")
          out.push({ module, name, local: value.text(), localNode: value, specifierNode: part, statementNode: statement, style: "require", typeOnly: false });
      }
    }
  }
  return out;
}

/** The top-level Testing Library imports and requires of `node`'s file. */
export function findImportsIn(node: SgNode): Import[] {
  return named(node.getRoot().root()).flatMap(bindingsOf);
}

/** The Testing Library binding an identifier refers to, or null. */
export function bindingOf(identifier: SgNode | null | undefined, imports: Import[]): Import | null {
  if (!identifier || identifier.kind() !== "identifier") return null;
  const declaration = definitionOf(identifier);
  if (!declaration) return null;
  return imports.find((i) => i.name && same(i.localNode, declaration)) ?? null;
}

/** What an expression names: `{ module, name }` for `render`, `RTL.render`, `userEvent` (a default import names `default`). Null for anything else. */
export function exportOf(expression: SgNode | null | undefined, imports: Import[]): { module: string; name: string } | null {
  const node = unwrap(expression);
  if (!node) return null;
  if (node.kind() === "identifier") {
    const binding = bindingOf(node, imports);
    return binding && binding.name !== "*" ? { module: binding.module, name: binding.name } : null;
  }
  if (node.kind() === "member_expression" && !node.children().some((c) => c.kind() === "optional_chain")) {
    const binding = bindingOf(unwrap(node.field("object")), imports);
    const prop = node.field("property");
    if (binding?.name === "*" && prop?.kind() === "property_identifier") return { module: binding.module, name: prop.text() };
  }
  return null;
}

/** Whether an expression names `name` of the React binding or the DOM library it re-exports. */
export function isApi(expression: SgNode | null | undefined, imports: Import[], name: string): boolean {
  const e = exportOf(expression, imports);
  return !!e && e.name === name && (e.module === REACT || e.module === `${REACT}/pure` || e.module === DOM);
}

/** Whether an expression is user-event's default export (or its `userEvent` named export). */
export function isUserEvent(expression: SgNode | null | undefined, imports: Import[]): boolean {
  const e = exportOf(expression, imports);
  return !!e && e.module === USER_EVENT && (e.name === "default" || e.name === "userEvent");
}
