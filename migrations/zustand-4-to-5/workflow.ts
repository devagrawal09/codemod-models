// codemod run .
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { zustand as zustand4 } from "@codemod-models/zustand-4";
import { canMigrateSelector, findUpgradeProblems, migrateImports, migrateSelector, migrateStore } from "./src/index.ts";

export default async function main() {
  await step(
    "Migrate Zustand 4 to 5",
    forEachFile({ language: "tsx", include: ["**/*.{ts,tsx,js,jsx}"], exclude: ["**/node_modules/**"] }, (file) => {
      const root = parse(file).root();
      const { findStores, findSelectors } = zustand4();
      // What no helper rewrites (zustand/context, destroy(), selectors that return new values every call), read before the edits.
      for (const problem of findUpgradeProblems(root)) console.warn(problem.message);
      commitChanges([
        ...migrateImports(root),
        ...findStores(root).flatMap(migrateStore),
        ...findSelectors(root).filter(canMigrateSelector).flatMap(migrateSelector),
      ]);
    }),
  );
}
