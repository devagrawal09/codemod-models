// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file` and the migrate
// helpers in scope, and the target is the files given (plus a
// requirements.txt pinning pydantic 1 unless one is given).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const migration = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const PYDANTIC_1 = "pydantic==1.10.21\n";

export async function run(body: string, files: FileTree): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { migrate, migrateFile, findManualSteps, bumpManifest } from ${JSON.stringify(migration)};

export default (file) => {
  if (!file.path.endsWith(".py")) return;
  const root = parse(file).root();
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const declares = Object.keys(files).some((f) => /(^|\/)(requirements[^/]*\.(txt|in)|pyproject\.toml|setup\.(py|cfg)|Pipfile)$/.test(f));
  return runCallback(path, { target: declares ? files : { "requirements.txt": PYDANTIC_1, ...files }, language: "python" });
}

/** `before` (one Python file) rewritten by the migration. */
export async function rewrite(before: string): Promise<string> {
  return output(await run("return root.commitEdits(migrateFile(root));", { "a.py": before })) as string;
}

/** What the migration leaves for a person in `before`, as `line: api`. */
export async function left(before: string): Promise<string[]> {
  return output(await run("return findManualSteps(root).map((m) => `${m.node.range().start.line + 1}: ${m.api}`);", { "a.py": before })) as string[];
}

/** What the callback returned for the one Python file. */
export function output(run: CallbackRun): unknown {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return run.outputs.find((o) => o.data !== undefined && o.data !== null)?.data;
}
