// codemod run .
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { solidRouter as router1 } from "@codemod-models/solid-router-1";
import { migrateFile } from "./src/index.ts";

export default async function main() {
  await step(
    "Migrate Solid Router 1 to 2",
    forEachFile(
      { language: "tsx", include: ["**/*.{ts,tsx,js,jsx}"], exclude: ["**/node_modules/**"], containing: "@solidjs/router" },
      (file) => {
        const root = parse(file).root();
        // Packages already on 2.x, or with no router declared, are left as they are.
        if (!router1().supports(root)) return;
        // Routers, links and <Navigate>s that can't migrate safely keep their 1.x form and import.
        commitChanges(migrateFile(root));
      },
    ),
  );
}
