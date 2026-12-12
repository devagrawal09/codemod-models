// Edits that take Enzyme out: bindings dropped from their import or require,
// and adapter setup removed.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { named, same } from "./ast.ts";
import type { Import } from "./bindings.ts";
import type { ConfigureCall } from "./config.ts";

/**
 * Drop `bindings` (all from one statement) from their import or require:
 * the whole statement when nothing else is left in it, else the remaining
 * names rewritten in place. Comments inside a rewritten brace list are lost.
 */
export function removeBindingsIn(bindings: Import[]): CommitChange[] {
  if (!bindings.length) return [];
  const statement = bindings[0].statementNode;
  if (bindings.some((b) => !same(b.statementNode, statement))) throw new Error("enzyme: removeBindings takes bindings of one statement");
  const all = statement.kind() === "import_statement" ? importParts(statement) : requireParts(statement);
  const kept = all.filter((part) => !bindings.some((b) => same(b.specifierNode, part) || same(b.localNode, part)));
  if (!kept.length) return [replace(statement, "")];
  if (statement.kind() === "import_statement") {
    const clause = named(statement).find((c) => c.kind() === "import_clause")!;
    const defaults = kept.filter((p) => p.kind() === "identifier").map((p) => p.text());
    const namespace = kept.find((p) => p.kind() === "namespace_import")?.text();
    const specs = kept.filter((p) => p.kind() === "import_specifier").map((p) => p.text());
    const parts = [...defaults, ...(namespace ? [namespace] : []), ...(specs.length ? [`{ ${specs.join(", ")} }`] : [])];
    return [replace(clause, parts.join(", "))];
  }
  const pattern = named(statement).map((d) => d.field("name")).find((p) => p?.kind() === "object_pattern")!;
  return [replace(pattern, `{ ${kept.map((p) => p.text()).join(", ")} }`)];
}

function importParts(statement: SgNode): SgNode[] {
  const clause = named(statement).find((c) => c.kind() === "import_clause");
  return named(clause).flatMap((part) => (part.kind() === "named_imports" ? named(part) : [part]));
}

function requireParts(statement: SgNode): SgNode[] {
  return named(statement)
    .filter((d) => d.kind() === "variable_declarator")
    .flatMap((d) => {
      const name = d.field("name");
      return name?.kind() === "object_pattern" ? named(name) : name ? [name] : [];
    });
}

/** Remove a `configure(...)` call's statement. Throws when the call is part of a larger expression. */
export function removeConfigureIn(call: ConfigureCall): CommitChange[] {
  const statement = call.node.parent();
  if (statement?.kind() !== "expression_statement") throw new Error("enzyme: configure() isn't a statement of its own");
  return [replace(statement, "")];
}
