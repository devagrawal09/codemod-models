import type { WorkflowFile } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
/** Writes a file. */
export function d(file: WorkflowFile) {
  file.write("x");
  const root = parse(file);
  root.write("y");
}
