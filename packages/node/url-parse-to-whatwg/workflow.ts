import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from "./src/index.ts";

export default async function main() {
  const result = await step("Move Node url.parse to WHATWG URL", forEachFile({
    include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"],
  }, (file) => {
    if (!file.text?.includes("url")) return undefined;
    const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
    const { changes, migrated, leftForReview } = migrateFile(root);
    if (changes.length) commitChanges(changes);
    return migrated || leftForReview ? { file: file.path, migrated, leftForReview } : undefined;
  }));
  return { files: result.outputs.filter(Boolean) };
}
