import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { drizzle } from "@codemod-models/drizzle-0";

// codemod run ./examples/extra-config-to-array
// (t) => ({ emailIdx: index("email_idx").on(t.email) })  →  (t) => [index("email_idx").on(t.email)]
export default async function main() {
  await step(
    "Indexes and constraints as arrays",
    forEachFile({ include: ["**/*.{ts,tsx}"], exclude: ["**/node_modules/**"] }, (file) => {
      if (!file.text.includes("drizzle-orm")) return;
      const root = parse(file).root();
      const { findTables, extraConfigToArray } = drizzle();
      commitChanges(findTables(root).flatMap(extraConfigToArray));
    }),
  );
}
