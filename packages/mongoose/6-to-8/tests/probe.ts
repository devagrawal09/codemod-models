import { parse } from "codemod/ast-grep";
import { commitChanges, type WorkflowFile } from "codemod/workflow";
import type { SgRoot } from "codemod/ast-grep";
import { migrateText } from "../src/index.ts";

function transform(root: SgRoot) {
  return migrateText(root);
}

export default function apply(file: WorkflowFile) {
  const root = parse(file);
  const text = transform(root);
  if (text !== null) commitChanges([root.root().replace(text)]);
}
