import type { Edit, SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { VALIDATOR_MODULES as V0_MODULES } from "@codemod-models/drizzle-0";
import { VALIDATOR_MODULES as V1_MODULES } from "@codemod-models/drizzle-1";
import { unquote } from "./util.ts";

/** Drizzle's 0.x validator packages and the 1.x entry points that replace them, matched by the library each builds for. */
export const VALIDATOR_MOVES: Record<string, string> = Object.fromEntries(
  Object.entries(V0_MODULES).map(([from, library]) => [from, Object.keys(V1_MODULES).find((to) => V1_MODULES[to] === library)!]),
);

/** `from "drizzle-zod"` → `from "drizzle-orm/zod"`, and the same for valibot, typebox and arktype, in imports and re-exports. */
export function migrateValidatorImports(root: SgNode): Edit[] {
  const edits: Edit[] = [];
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const source = statement.field("source");
    const moved = source ? VALIDATOR_MOVES[unquote(source.text())] : undefined;
    if (source && moved) edits.push(replace(source, `${source.text()[0]}${moved}${source.text()[0]}`));
  }
  return edits;
}
