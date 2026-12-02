// nuqs 1 → 2: parser imports move off `nuqs/parsers` and `queryTypes` members
// become `parseAs*` parsers. Adding the <NuqsAdapter> for your framework is
// left to you (it depends on the framework's root file).
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { migrateParsersImport, migrateQueryTypes } from "./src/index.ts";

const files = {
  include: ["**/*.{ts,tsx,js,jsx}"],
  exclude: ["**/node_modules/**", "**/dist/**", "**/build/**"],
};

export default async function main() {
  await step("Move off nuqs 1 parser APIs", forEachFile(files, (file) => {
    const root = parse(file).root();
    commitChanges([...migrateParsersImport(root), ...migrateQueryTypes(root)]);
  }));
}
