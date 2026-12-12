/**
 * codemod run . : moves simple JSON request and request-promise calls to the global fetch, and flags what it
 * can't move with one TODO per binding or statement. Files whose target permits a Node below 18 (package.json
 * engines, .nvmrc, action runtimes, CI) only get a TODO naming the evidence. It doesn't edit package.json.
 */
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile, oldNodeTarget } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.ts", "**/*.d.mts", "**/*.d.cts"];

export default async function main() {
  const result = await step(
    "Move request calls to fetch",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/request/.test(file.text ?? "")) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const migrated = migrateFile(root, { oldNode: oldNodeTarget(file.path) ?? null });
      commitChanges(migrated.changes);
      return migrated.migrated || migrated.flagged ? { file: file.path, migrated: migrated.migrated, flagged: migrated.flagged } : undefined;
    }),
  );
  const files = result.outputs.filter((o): o is { file: string; migrated: number; flagged: number } => !!o);
  return { files, leftForYou: files.filter((f) => f.flagged).map((f) => f.file) };
}
