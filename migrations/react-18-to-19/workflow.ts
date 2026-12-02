// codemod run .
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { migrateFile } from "./src/index.ts";

export default async function main() {
  await step(
    "Migrate to React 19",
    forEachFile("**/*.{ts,tsx,js,jsx}", (file) => {
      const changes = migrateFile(parse(file).root());
      if (changes.length) commitChanges(changes);
    }),
  );
}
