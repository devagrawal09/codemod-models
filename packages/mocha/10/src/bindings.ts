// Which identifiers are Mocha's: through an import from `mocha`, a CommonJS
// `require("mocha")` binding, or as a global the interface (`ui`) injects.
// A local that shadows a name (`const it = ...`, a parameter) is never Mocha's.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { callArgs, contains, named, stringValue, topLevel, unwrap } from "./ast.ts";

export const MODULE = "mocha";

/** What each interface injects as globals. */
export const UI_GLOBALS: Record<string, ReadonlySet<string>> = {
  bdd: new Set(["describe", "context", "it", "specify", "before", "after", "beforeEach", "afterEach", "xdescribe", "xcontext", "xit", "xspecify", "run"]),
  tdd: new Set(["suite", "test", "suiteSetup", "suiteTeardown", "setup", "teardown", "run"]),
  qunit: new Set(["suite", "test", "before", "after", "beforeEach", "afterEach", "run"]),
};

/** Names a `mocha` import or `require("mocha")` binding may take (all interfaces). */
export const EXPORTS = new Set([...UI_GLOBALS.bdd, ...UI_GLOBALS.tdd, ...UI_GLOBALS.qunit]);

/** One named binding of `mocha`: an ESM import or a CommonJS require. */
export interface Import {
  /** The export's name: `describe`, `it`. */
  name: string;
  /** The local binding: `cleanup` in `afterEach as cleanup`, else the name. */
  local: string;
  /** `import { ... }`, or `const { ... } = require("mocha")` / `const it = require("mocha").it`. */
  kind: "import" | "require";
  /** The import specifier, the destructuring property, or the declarator. */
  specifierNode: SgNode;
  localNode: SgNode;
  /** The import statement or variable declaration. */
  statementNode: SgNode;
  /** `import type { ... }` or `{ type X }`. */
  typeOnly: boolean;
}

/** A `mocha` binding the model can't follow by name. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "namespace" | "default" | "side-effect" | "require" | "dynamic-import";
}

/** The `mocha` import statements of `node`'s file. */
export function importStatements(node: SgNode): SgNode[] {
  return topLevel(node).filter((s) => s.kind() === "import_statement" && stringValue(s.field("source")) === MODULE);
}

/** `require("mocha")`: whether `node` is that call. */
export function isRequireOf(node: SgNode | null | undefined, module: string): boolean {
  const n = unwrap(node);
  return n?.kind() === "call_expression" && n.field("function")?.text() === "require" && callArgs(n).length === 1 && stringValue(callArgs(n)[0]) === module;
}

/** The top-level `const ... = require(module)` and `const x = require(module).y` declarations of a file. */
export function requireDeclarations(node: SgNode, module: string): { statement: SgNode; declarator: SgNode; member: string | null }[] {
  const out: { statement: SgNode; declarator: SgNode; member: string | null }[] = [];
  for (const statement of topLevel(node)) {
    if (statement.kind() !== "lexical_declaration" && statement.kind() !== "variable_declaration") continue;
    for (const declarator of named(statement).filter((d) => d.kind() === "variable_declarator")) {
      const value = unwrap(declarator.field("value"));
      if (isRequireOf(value, module)) out.push({ statement, declarator, member: null });
      else if (value?.kind() === "member_expression" && isRequireOf(value.field("object"), module) && !value.children().some((c) => c.kind() === "optional_chain"))
        out.push({ statement, declarator, member: value.field("property")?.text() ?? null });
    }
  }
  return out;
}

/** Named bindings of `module` from imports and requires (shared by the models of this repo's test libraries). */
export function namedBindings(node: SgNode, module: string, statements: SgNode[]): Import[] {
  const out: Import[] = [];
  for (const statement of statements) {
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (!name || !local) continue;
      out.push({ name: name.text(), local: local.text(), kind: "import", specifierNode: spec, localNode: local, statementNode: statement, typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type") });
    }
  }
  for (const { statement, declarator, member } of requireDeclarations(node, module)) {
    const pattern = declarator.field("name");
    if (member && pattern?.kind() === "identifier") {
      out.push({ name: member, local: pattern.text(), kind: "require", specifierNode: declarator, localNode: pattern, statementNode: statement, typeOnly: false });
    } else if (!member && pattern?.kind() === "object_pattern") {
      for (const p of named(pattern)) {
        if (p.kind() === "shorthand_property_identifier_pattern")
          out.push({ name: p.text(), local: p.text(), kind: "require", specifierNode: p, localNode: p, statementNode: statement, typeOnly: false });
        else if (p.kind() === "pair_pattern" && p.field("value")?.kind() === "identifier")
          out.push({ name: p.field("key")?.text() ?? "", local: p.field("value")!.text(), kind: "require", specifierNode: p, localNode: p.field("value")!, statementNode: statement, typeOnly: false });
      }
    }
  }
  return out;
}

export function findImportsIn(node: SgNode): Import[] {
  return namedBindings(node, MODULE, importStatements(node));
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  for (const statement of importStatements(node)) {
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (!clause) out.push({ node: statement, kind: "side-effect" });
    if (statement.find({ rule: { kind: "namespace_import" } })) out.push({ node: statement, kind: "namespace" });
    if (clause && named(clause).some((c) => c.kind() === "identifier")) out.push({ node: statement, kind: "default" });
  }
  const declared = requireDeclarations(node, MODULE);
  const root = node.getRoot().root();
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const kind = fn?.text() === "require" ? "require" : fn?.kind() === "import" ? "dynamic-import" : null;
    if (!kind || stringValue(callArgs(call)[0]) !== MODULE) continue;
    // A require whose bindings findImports follows by name isn't opaque.
    const d = declared.find((x) => contains(x.declarator, call));
    if (d && (d.member ? d.declarator.field("name")?.kind() === "identifier" : d.declarator.field("name")?.kind() === "object_pattern")) continue;
    out.push({ node: call, kind });
  }
  return out;
}

/** The declaration an identifier refers to in its file, or null for a global. */
export function definitionOf(identifier: SgNode): SgNode | null {
  return symbols("tsx").definition.get(identifier)?.[0]?.node ?? null;
}

/**
 * The binding of `bindings` an identifier refers to: the one whose
 * statement holds its declaration under the same local name. Undefined for
 * a global, null for some other local.
 */
export function bindingOf<T extends { local: string; statementNode: SgNode }>(identifier: SgNode, bindings: T[]): T | null | undefined {
  const declaration = definitionOf(identifier);
  if (!declaration) return undefined;
  return bindings.find((b) => b.local === identifier.text() && contains(b.statementNode, declaration)) ?? null;
}

/**
 * The Mocha export an identifier refers to (`describe`, `it`), following
 * aliases of `mocha` imports and requires; a global from `globals` when
 * nothing in the file declares the name. Null for anything else.
 */
export function exportOf(identifier: SgNode | null | undefined, globals: ReadonlySet<string>, imports: Import[]): string | null {
  if (!identifier || identifier.kind() !== "identifier") return null;
  const binding = bindingOf(identifier, imports);
  if (binding === undefined) return globals.has(identifier.text()) ? identifier.text() : null;
  return binding && !binding.typeOnly && EXPORTS.has(binding.name) ? binding.name : null;
}
