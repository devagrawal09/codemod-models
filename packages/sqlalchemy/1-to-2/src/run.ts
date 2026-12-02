// Running a rewrite on one file of a forEachFile step.
import { parse, type SgNode } from "codemod/ast-grep";
import { commitChanges, type WorkflowFile } from "codemod/workflow";
import type { Rewrite } from "./util.ts";
import { declaresSqlAlchemy1 } from "./version.ts";

/** Whether a file can hold SQLAlchemy code: it imports it, or runs queries and statements on objects it was handed. */
export const mayUse = (text: string) => /sqlalchemy|\.query\(|\.execute\(|\.scalar\(|\.connect\(|\.table_names\(|\.has_table\(|\[["']/.test(text);

/** Commit a file's rewrite; what it couldn't rewrite comes back, one message each. */
export function rewriteFile(file: WorkflowFile, rewrite: (root: SgNode) => Rewrite): string[] | undefined {
  if (!mayUse(file.text) || !declaresSqlAlchemy1(file.path)) return undefined;
  const root = parse(file).root();
  let result: Rewrite;
  try {
    result = rewrite(root);
  } catch (error) {
    return [`${file.path}: ${String(error instanceof Error ? error.message : error)}`];
  }
  if (result.edits.length) {
    try {
      commitChanges(result.edits);
    } catch (error) {
      return [`${file.path}: edits that couldn't be applied together (${String(error instanceof Error ? error.message : error)}); the file is left as it was for this step`];
    }
  }
  return result.left.length ? result.left : undefined;
}

