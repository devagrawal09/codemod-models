/**
 * codemod run . : moves buffered node-fetch 2 and 3 calls to the global fetch, removing a binding only when every
 * use of it moves, and flags the rest. Files whose target permits a Node below 18 (package.json engines, .nvmrc,
 * action and Serverless runtimes, CI) get a TODO naming the evidence instead. It doesn't edit package.json.
 */
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile, oldNodeTarget } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.ts", "**/*.d.mts", "**/*.d.cts"];

/** The node-fetch major the nearest package.json declares: 2, or 3 by default. */
function majorOf(path: string): 2 | 3 {
  const min = dependencies().packageOf(path, { all: true })?.declaration("node-fetch")?.minVersion();
  return min?.startsWith("2.") ? 2 : 3;
}

export default async function main() {
  const result = await step(
    "Move node-fetch calls to fetch",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/node-fetch/.test(file.text ?? "")) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const migrated = migrateFile(root, { oldNode: oldNodeTarget(file.path, { serverless: true }) ?? null, major: majorOf(file.path) });
      commitChanges(migrated.changes);
      return migrated.migrated || migrated.flagged ? { file: file.path, migrated: migrated.migrated, flagged: migrated.flagged } : undefined;
    }),
  );
  const files = result.outputs.filter((o): o is { file: string; migrated: number; flagged: number } => !!o);
  return { files, leftForYou: files.filter((f) => f.flagged).map((f) => f.file) };
}
