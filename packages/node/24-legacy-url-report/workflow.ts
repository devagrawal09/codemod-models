import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { reportFile } from "./src/index.ts";

export default async function main() {
  const result = await step("Report legacy Node URL parser uses", forEachFile({
    include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"],
  }, (file) => {
    if (!file.text?.includes("url")) return undefined;
    const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
    const uses = reportFile(root);
    return uses.length ? { file: file.path, uses } : undefined;
  }));
  return { files: result.outputs.filter(Boolean) };
}
