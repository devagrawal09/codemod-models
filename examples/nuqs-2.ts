// nuqs 1.x → 2: parser imports and queryTypes. Adding the <NuqsAdapter> for
// your framework is left to you (it depends on the framework's root file).
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { nuqs } from "@jssg-models/nuqs";

export default async () => {
  await step("Move off nuqs 1.x parser APIs", forEachFile("**/*.{ts,tsx}", (file) => {
    const root = parse(file).root();
    const { migrateQueryTypes, migrateParsersImport } = nuqs();
    commitChanges([...migrateParsersImport(root), ...migrateQueryTypes(root)]);
  }));
};
