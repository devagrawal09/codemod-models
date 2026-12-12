import { parse } from "codemod/ast-grep";
import type { WorkflowFile } from "codemod/workflow";
import { readFile } from "../src/index.ts";
export default function collect(file: WorkflowFile) {
  const facts = readFile(parse(file), file.path);
  return JSON.parse(
    JSON.stringify(facts, (k, v) => (k === "node" ? undefined : v)),
  );
}
