// Respect the project's existing simple-import-sort groups, including custom
// aliases. No blanket eslint --fix: other rules may change application code.
export const SORT_WRITTEN_IMPORTS = `
const { createRequire } = require("node:module");
const { existsSync } = require("node:fs");
const { relative, resolve } = require("node:path");
const report = (outcome) => console.log("NEXT_IMPORT_SORT=" + JSON.stringify(outcome));
async function main() {
  const [, dir, ...written] = process.argv;
  const paths = [...new Set(written)].map((path) => resolve(path)).filter((path) => existsSync(path));
  const { ESLint } = createRequire(resolve(dir, "package.json"))("eslint");
  if (!paths.length) return report({ files: [] });
  const eslint = new ESLint({
    cwd: resolve(dir),
    fix: (message) => message.ruleId === "simple-import-sort/imports",
    errorOnUnmatchedPattern: false,
  });
  const results = await eslint.lintFiles(paths);
  await ESLint.outputFixes(results);
  const changed = results.filter((result) => result.output !== undefined)
    .map((result) => relative(process.cwd(), result.filePath).split("\\\\").join("/")).sort();
  console.log("Sorted imports in " + changed.length + " migrated files.");
  report({ files: changed });
}
main().catch((error) => {
  console.warn("Import sorting skipped: " + error.message);
  report({ files: [], skipped: String(error.message ?? error) });
});
`;

export function importSortOutcome(stdout: string): { files: string[]; skipped?: string } {
  const line = stdout.split("\n").find((line) => line.startsWith("NEXT_IMPORT_SORT="));
  if (!line) return { files: [], skipped: "ESLint reported no import-sort outcome" };
  return JSON.parse(line.slice("NEXT_IMPORT_SORT=".length));
}
