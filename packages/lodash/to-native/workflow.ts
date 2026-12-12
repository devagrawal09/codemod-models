import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"];

export default async function main() {
  const result = await step(
    "Replace safe Lodash calls",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/lodash/.test(file.text ?? "")) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const { changes, migrated, removed } = migrateFile(root);
      commitChanges(changes);
      return migrated ? { file: file.path, migrated, removed } : undefined;
    }),
  );
  return { files: result.outputs.filter((o) => !!o) };
}
