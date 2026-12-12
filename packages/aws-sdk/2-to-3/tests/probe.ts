import { parse } from "codemod/ast-grep";
import type { WorkflowFile } from "codemod/workflow";
import { migrateText } from "../src/index.ts";

function preview(file: WorkflowFile) {
  const text = migrateText(parse(file));
  if (text !== null) file.write(text);
}

export default preview;
