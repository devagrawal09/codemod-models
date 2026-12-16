// Respect the project's existing simple-import-sort groups, including custom
// aliases. No blanket eslint --fix: other rules may change application code.
export const SORT_WRITTEN_IMPORTS = `
const { createRequire } = require("node:module");
const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
async function main() {
  const [, dir, ...written] = process.argv;
  const paths = [...new Set(written)].map((path) => resolve(path)).filter((path) => existsSync(path));
  const { ESLint } = createRequire(resolve(dir, "package.json"))("eslint");
  if (!paths.length) return;
  const eslint = new ESLint({
    cwd: resolve(dir),
    fix: (message) => message.ruleId === "simple-import-sort/imports",
    errorOnUnmatchedPattern: false,
  });
  const results = await eslint.lintFiles(paths);
  await ESLint.outputFixes(results);
  console.log("Sorted imports in " + results.filter((result) => result.output !== undefined).length + " migrated files.");
}
main().catch((error) => console.warn("Import sorting skipped: " + error.message));
`;
