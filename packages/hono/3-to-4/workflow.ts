// codemod run .
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { findRewriteWarnings, findUpgradeProblems, migrateFile } from "./src/index.ts";

export default async function main() {
  await step(
    "Migrate Hono 3 to 4",
    forEachFile({ include: ["**/*.{ts,tsx,mts,cts}"], exclude: ["**/node_modules/**"], containing: "hono" }, (file) => {
      const root = parse(file, { language: file.path.endsWith(".tsx") ? "tsx" : "typescript" }).root();
      // Only files that import Hono: the model's version check would throw on the rest of a mixed workspace.
      if (!root.find({ rule: { kind: "import_statement", has: { field: "source", regex: "^['\"]hono(/|['\"])" } } })) return;
      // What no helper rewrites, read before the edits.
      for (const problem of findUpgradeProblems(root)) console.warn(problem.message);
      for (const warning of findRewriteWarnings(root)) console.warn(warning.message);
      commitChanges(migrateFile(root));
    }),
  );
}
