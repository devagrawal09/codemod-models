// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file` and every model
// helper in scope, and the target is the files given (plus a
// requirements.txt pinning pydantic 2 unless the files declare pydantic).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const model = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const PYDANTIC_2 = "pydantic==2.9.2\n";

export interface RunOptions {
  /** Run on this file only. */
  on?: string;
  /** Options for `pydantic()`. */
  options?: string;
}

export async function run(body: string, files: FileTree, options: RunOptions = {}): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { pydantic } from ${JSON.stringify(model)};

export default (file) => {
  if (!file.path.endsWith(".py")) return;
  ${options.on ? `if (file.path !== ${JSON.stringify(options.on)}) return;` : ""}
  const root = parse(file).root();
  const model = pydantic(${options.options ?? ""});
  const { ${HELPERS.join(", ")} } = model;
  const text = (n) => n ? n.text() : null;
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const declares = Object.keys(files).some((f) => /(^|\/)(requirements[^/]*\.(txt|in)|pyproject\.toml|setup\.(py|cfg)|Pipfile)$/.test(f));
  const target = declares ? files : { "requirements.txt": PYDANTIC_2, ...files };
  return runCallback(path, { target, language: "python" });
}

/** What the callback returned for `path` (or the only Python file). */
export function output(run: CallbackRun, path?: string): unknown {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  const found = path ? run.outputs.find((o) => o.file === path) : run.outputs.find((o) => o.data !== undefined && o.data !== null);
  return found?.data;
}

/** Why the callback failed on `path`. */
export function failure(run: CallbackRun, path?: string): string {
  const found = path ? run.failures.find((f) => f.path === path) : run.failures[0];
  if (!found) throw new Error(`expected a failure, got outputs ${JSON.stringify(run.outputs)}`);
  return found.error;
}

const HELPERS = [
  "apiOf", "findImports", "findApiUses", "findCalls", "staticValue", "argumentsOf",
  "findModels", "modelOf", "isModel", "findFields", "fieldOf", "findConfigs", "optionValue", "isOptionalAnnotation",
  "annotatedMetadata", "findValidators", "findAnnotatedValidators", "findSerializers", "findComputedFields",
  "findDataclasses", "findModelCalls", "findUnresolvedModelCalls", "receiverModel", "findConstrainedTypes",
  "findTypeUses", "findTypeAdapters", "findCustomTypes", "findErrorUses", "findDeprecated", "replaceDeprecated",
];
