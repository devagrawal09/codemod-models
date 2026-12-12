// Which identifiers are Jest's: through an import from `@jest/globals`, or as
// an injected global (Jest's default, unless `injectGlobals: false`). A local
// that shadows a name (`const jest = ...`, a parameter) is never Jest's.

import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { callArgs, fileOf, named, stringValue, topLevel } from "./ast.ts";
import { syntacticDefinition } from "./scope.ts";

export const MODULE = "@jest/globals";

/** What Jest injects as globals (and `@jest/globals` exports). */
export const GLOBALS = new Set([
  "describe", "fdescribe", "xdescribe", "it", "fit", "xit", "test", "xtest", "expect", "jest",
  "beforeAll", "afterAll", "beforeEach", "afterEach",
]);

/** One named import of `@jest/globals`. */
export interface Import {
  /** The export's name: `jest`, `describe`. */
  name: string;
  /** The local binding: `j` in `jest as j`, else the name. */
  local: string;
  specifierNode: SgNode;
  localNode: SgNode;
  statementNode: SgNode;
  /** `import type { ... }` or `{ type X }`. */
  typeOnly: boolean;
}

/** A `@jest/globals` binding the model can't follow by name: a namespace or default import, `require()`, a dynamic `import()`. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "namespace" | "default" | "require" | "dynamic-import";
}

/** The `@jest/globals` import statements of `node`'s file. */
export function importStatements(node: SgNode): SgNode[] {
  return topLevel(node).filter((s) => s.kind() === "import_statement" && stringValue(s.field("source")) === MODULE);
}

export function findImportsIn(node: SgNode): Import[] {
  const out: Import[] = [];
  for (const statement of importStatements(node)) {
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (!name || !local) continue;
      out.push({
        name: name.text(),
        local: local.text(),
        specifierNode: spec,
        localNode: local,
        statementNode: statement,
        typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type"),
      });
    }
  }
  return out;
}

export function findOpaqueBindingsIn(node: SgNode): OpaqueBinding[] {
  const out: OpaqueBinding[] = [];
  for (const statement of importStatements(node)) {
    if (statement.find({ rule: { kind: "namespace_import" } })) out.push({ node: statement, kind: "namespace" });
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (clause && named(clause).some((c) => c.kind() === "identifier")) out.push({ node: statement, kind: "default" });
  }
  const root = node.getRoot().root();
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const kind = fn?.text() === "require" ? "require" : fn?.kind() === "import" ? "dynamic-import" : null;
    if (kind && stringValue(callArgs(call)[0]) === MODULE) out.push({ node: call, kind });
  }
  return out;
}

const unparsable = new Set<string>();

/**
 * The declaration an identifier refers to in its file, or null for a global.
 * jssg's semantic analysis, or a syntactic scope walk for files it can't
 * parse (JSX in a .js file).
 */
export function definitionOf(identifier: SgNode): SgNode | null {
  const file = fileOf(identifier);
  if (!unparsable.has(file)) {
    try {
      return symbols("tsx").definition.get(identifier)?.[0]?.node ?? null;
    } catch {
      unparsable.add(file);
    }
  }
  return syntacticDefinition(identifier);
}

/**
 * The Jest export an identifier refers to (`describe`, `jest`), following
 * aliases of `@jest/globals` imports; a global when `globals` is on and
 * nothing in the file declares the name. Null for anything else.
 */
export function exportOf(identifier: SgNode | null | undefined, globals: boolean): string | null {
  if (!identifier || (identifier.kind() !== "identifier" && identifier.kind() !== "type_identifier")) return null;
  const declaration = definitionOf(identifier);
  if (!declaration) return globals && GLOBALS.has(identifier.text()) ? identifier.text() : null;
  const spec = declaration.kind() === "import_specifier" ? declaration : declaration.ancestors().find((a) => a.kind() === "import_specifier");
  if (!spec) return null;
  const statement = spec.ancestors().find((a) => a.kind() === "import_statement");
  if (stringValue(statement?.field("source")) !== MODULE) return null;
  return spec.field("name")?.text() ?? null;
}
