// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file`, `commitChanges` and every model
// helper in scope, and the target is the files given (plus a package.json on
// zod 4 unless one is given).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const model = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const ZOD_4 = JSON.stringify({ dependencies: { zod: "^4.1.12" } });

export interface RunOptions {
  /** Run on this file only. */
  on?: string;
  /** Options for `zod()`. */
  options?: string;
}

export async function run(body: string, files: FileTree, options: RunOptions = {}): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { zod } from ${JSON.stringify(model)};

export default (file) => {
  ${options.on ? `if (file.path !== ${JSON.stringify(options.on)}) return;` : ""}
  const root = parse(file).root();
  const model = zod(${options.options ?? ""});
  const { ${HELPERS.join(", ")} } = model;
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const target = { "package.json": ZOD_4, ...files };
  const language = Object.keys(files).some((f) => f.endsWith(".tsx")) ? "tsx" : "typescript";
  return runCallback(path, { target, language });
}

/** What the callback returned for `path`. */
export function output(run: CallbackRun, path?: string): unknown {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  const found = path ? run.outputs.find((o) => o.file === path) : run.outputs[0];
  return found?.data;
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

const HELPERS = [
  "apiOf",
  "staticValue",
  "schemaOf",
  "isSchema",
  "findSchemas",
  "shapeOf",
  "findMethodCalls",
  "findParses",
  "findRefinements",
  "findErrorCustomizations",
  "findErrorUses",
  "isZodError",
  "findIssueCodes",
  "findInferredTypes",
  "findTypeReferences",
  "useRootImport",
  "findDeprecated",
  "replaceDeprecated",
];
