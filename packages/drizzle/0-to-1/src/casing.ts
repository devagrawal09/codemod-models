import type { Edit, SgNode } from "codemod/ast-grep";
import { ensureImport, replace } from "codemod/ast-edit";
import { drizzle as drizzle0, CREATOR_FUNCTIONS, SCHEMA_FUNCTIONS, TABLE_FUNCTIONS } from "@codemod-models/drizzle-0";
import { args, where } from "./util.ts";

const OBJECTS = { snake_case: "snakeCase", camelCase: "camelCase" } as const;

/**
 * Move a 0.x client's `casing` onto the tables, since 1.x drops it from
 * `drizzle()`: `pgTable(` becomes `snakeCase.table(` (or `camelCase.table(`),
 * `pgSchema("auth")` becomes `snakeCase.schema("auth")`, and
 * `pgTableCreator(fn)` gets the casing as its second argument. Throws for a
 * `pgTable.withRLS(...)` table, which has no cased form.
 */
export function migrateCasing(root: SgNode, casing: "snake_case" | "camelCase"): Edit[] {
  const model = drizzle0();
  const edits: Edit[] = [];
  const imported = new Map<string, string>();
  const objectFrom = (module: string) => {
    let name = imported.get(module);
    if (!name) {
      const result = ensureImport(root, { from: module, name: OBJECTS[casing] });
      name = result.name;
      imported.set(module, name);
      if (result.edit) edits.push(result.edit);
    }
    return name;
  };
  for (const table of model.findTables(root)) {
    if (table.rls) throw new Error(`${where(table.node)}: ${table.name ?? "this table"} uses ${table.api}, which has no ${OBJECTS[casing]} form; give its columns database names by hand`);
    if (table.api in TABLE_FUNCTIONS) {
      const callee = table.node.field("function")!;
      const api = model.apiOf(callee)!;
      edits.push(replace(callee, `${objectFrom(api.module)}.table`));
    }
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function")!;
    const api = model.apiOf(callee);
    if (!api) continue;
    if (api.name in SCHEMA_FUNCTIONS && api.name !== "mysqlDatabase") edits.push(replace(callee, `${objectFrom(api.module)}.schema`));
    // Replacing the argument, not insertAfter, which drops the comma after a single-item list.
    if (api.name in CREATOR_FUNCTIONS && args(call).length === 1) edits.push(replace(args(call)[0]!, `${args(call)[0]!.text()}, ${JSON.stringify(casing)}`));
  }
  return edits;
}
