// @codemod-models/next-14-to-15: helpers that rewrite Next.js 14 code into Next.js 15 code.
// Each reads with the Next.js 14 model and writes with the Next.js 15 one,
// which is created with { checkVersion: false } because the app's
// package.json still declares 14 until the migration bumps it.
import type { Edit, SgNode } from "codemod/ast-grep";
import { next as next14 } from "@codemod-models/next-14";
import { next as next15 } from "@codemod-models/next-15";

/** Statements that end without a semicolon run into a next line that starts with `(`. */
const OPEN_ENDED = ["expression_statement", "lexical_declaration", "variable_declaration"];

/**
 * `;` in front of an edit that makes a statement start with `(` when the
 * statement before it has no semicolon: `cookies().set()` after `f()` on its
 * own line becomes `;(await cookies()).set()`, not a call of `f()`'s result.
 */
function guardAsi(root: SgNode, edits: Edit[]): Edit[] {
  const starts = new Map<number, SgNode>();
  for (const statement of root.findAll({ rule: { kind: "expression_statement" } })) {
    starts.set(statement.range().start.index, statement);
  }
  return edits.map((edit) => {
    const statement = edit.insertedText.startsWith("(") ? starts.get(edit.startPos) : undefined;
    const before = statement?.prevAll().find((s) => s.isNamed() && s.kind() !== "comment");
    if (!before || !OPEN_ENDED.includes(String(before.kind())) || before.text().trimEnd().endsWith(";")) return edit;
    // Changed in place: an Edit carries its file in fields a spread doesn't copy.
    edit.insertedText = `;${edit.insertedText}`;
    return edit;
  });
}

/**
 * Awaits every request API the file reads synchronously (`cookies().get()`,
 * `params.id`), which Next.js 15 makes asynchronous, and makes the functions
 * around them async. Throws, naming the file and line, for a read it can't
 * await safely: in a client component, or in a function Next.js doesn't call
 * itself. Throws too when the file's app isn't on Next.js 14.
 *
 * ```ts
 * commitChanges(migrateRequestApis(root));
 * ```
 */
export function migrateRequestApis(node: SgNode): Edit[] {
  const reads = next14().findRequestApis(node).filter((use) => use.access === "read");
  if (!reads.length) return [];
  return guardAsi(node.getRoot().root(), next15({ checkVersion: false }).awaitRequestApis(node));
}
