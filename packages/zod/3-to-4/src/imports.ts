import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

import { namedChildren, quoted, unquote } from "./shared.ts";

export interface MigrateImportsOptions {
  /**
   * Where the migrated code imports Zod from. `"zod"` (the default) for zod
   * 4.x; `"zod/v4"` to move file by file on zod 3.25, where `zod` is still
   * Zod 3.
   */
  to?: "zod" | "zod/v4";
}

/**
 * Imports of Zod 3 (`zod/v3`, and `zod` when `to` is `"zod/v4"`) move to
 * where the migrated code reads Zod 4: in `import`, `export ... from`,
 * `require()` and `import()`.
 */
export function migrateImports(node: SgNode, options: MigrateImportsOptions = {}): CommitChange[] {
  const to = options.to ?? "zod";
  const from = to === "zod" ? ["zod/v3"] : ["zod", "zod/v3"];
  const edits: CommitChange[] = [];
  for (const source of moduleStrings(node)) {
    if (from.includes(unquote(source.text()))) edits.push(replace(source, quoted(source, to)));
  }
  return edits;
}

function moduleStrings(node: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const statement of node.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const source = statement.field("source");
    if (source?.is("string")) out.push(source);
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!(callee?.is("import") || (callee?.is("identifier") && callee.text() === "require"))) continue;
    const first = namedChildren(call.field("arguments"))[0];
    if (first?.is("string")) out.push(first);
  }
  return out;
}
