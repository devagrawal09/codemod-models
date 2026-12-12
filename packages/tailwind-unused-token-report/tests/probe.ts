import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { collectFile, findPotentiallyUnused } from "../workflow.ts";

export default async function main() {
  const run = await step(
    "Read fixture findings",
    forEachFile({ language: "css" }, (file) => ({
      file: file.path,
      data: findPotentiallyUnused([collectFile(parse(file), file.path)]),
    })),
  );
  if (run.failures.length) throw new Error(JSON.stringify(run.failures));
  return run.outputs;
}
