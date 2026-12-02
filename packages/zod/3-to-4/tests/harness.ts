// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file`, `commitChanges`
// and every migrate helper in scope, and the target is the files given (plus
// a package.json on zod 3 unless one is given).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const migration = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const ZOD_3 = JSON.stringify({ dependencies: { zod: "^3.23.8" } });

const HELPERS = [
  "migrateFile",
  "migrateImports",
  "migrateErrorParams",
  "migrateErrorMembers",
  "migrateIssueCodes",
  "migrateSchemas",
  "migrateTypes",
  "findManualSteps",
];

export async function run(body: string, files: FileTree): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { ${HELPERS.join(", ")} } from ${JSON.stringify(migration)};

export default (file) => {
  const root = parse(file).root();
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const language = Object.keys(files).some((f) => f.endsWith(".tsx")) ? "tsx" : "typescript";
  return runCallback(path, { target: { "package.json": ZOD_3, ...files }, language });
}

/** `before` (one file, after a `z` import) rewritten by `helper`: the new text after the import. */
export async function rewrite(helper: string, before: string, preamble = `import { z } from "zod";\n`): Promise<string> {
  const r = await run(`return root.commitEdits(${helper});`, { "a.ts": preamble + before });
  if (r.failures.length) throw new Error(r.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  const text = r.outputs[0]?.data as string;
  if (!text.startsWith(preamble)) return text;
  return text.slice(preamble.length);
}

/** What the callback returned for the one file. */
export function output(run: CallbackRun): unknown {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return run.outputs[0]?.data;
}
