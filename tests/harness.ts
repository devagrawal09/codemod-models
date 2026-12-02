// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file` and the migrate
// helpers in scope, and the target is the files given (plus a package.json on
// nuqs 1 unless one is given).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const migration = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const NUQS_1 = JSON.stringify({ dependencies: { nuqs: "^1.20.0" } });

export async function run(body: string, files: FileTree): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { migrateParsersImport, migrateQueryTypes } from ${JSON.stringify(migration)};

export default (file) => {
  const root = parse(file).root();
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const language = Object.keys(files).some((f) => f.endsWith(".tsx")) ? "tsx" : "typescript";
  return runCallback(path, { target: { "package.json": NUQS_1, ...files }, language });
}

/** The files the run changed, with their new text; fails with the callback's errors. */
export function changes(run: CallbackRun): Record<string, string | null> {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return { ...run.changes };
}

/** Why the callback failed on `path`. */
export function failure(run: CallbackRun, path?: string): string {
  const found = path ? run.failures.find((f) => f.path === path) : run.failures[0];
  if (!found) throw new Error(`expected a failure, got outputs ${JSON.stringify(run.outputs)}`);
  return found.error;
}
