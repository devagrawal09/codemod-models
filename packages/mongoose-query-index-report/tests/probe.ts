import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { reportUnindexed } from "../workflow.ts";

export default async function main() {
  const run = await step(
    "Read fixture findings",
    forEachFile({ language: "javascript" }, (file) => ({
      file: file.path,
      data: reportUnindexed(parse(file), {
        semanticLanguage: "javascript",
      }).map((f) => ({
        model: f.model,
        fields: f.fields,
        line: f.queryLocation.line,
        schemaLine: f.schemaLocation.line,
        reason: f.reason,
      })),
    })),
  );
  if (run.failures.length) throw new Error(JSON.stringify(run.failures));
  return [...run.outputs].sort((a, b) => a.file.localeCompare(b.file));
}
