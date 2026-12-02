// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback with `root`, `file` and every model
// helper in scope, and the target is the files given (plus a package.json on
// React 19 unless one is given).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, runWorkflow, type CallbackRun, type FileTree, type WorkflowRun } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const model = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const REACT_19 = JSON.stringify({ dependencies: { react: "^19.1.0" } });
export const REACT_18 = JSON.stringify({ dependencies: { react: "^18.3.1" } });

export interface RunOptions {
  /** Run on this file only. */
  on?: string;
  /** Options for `react()`. */
  options?: string;
  /**
   * Run `body` as a forEachFile step of a real workflow, so edits it commits
   * to other files are kept (a callback test keeps only the file under test).
   */
  workflow?: boolean;
}

type Run = CallbackRun | WorkflowRun;

export async function run(body: string, files: FileTree, options: RunOptions & { workflow: true }): Promise<WorkflowRun>;
export async function run(body: string, files: FileTree, options?: RunOptions): Promise<CallbackRun>;
export async function run(body: string, files: FileTree, options: RunOptions = {}): Promise<Run> {
  const callback = `(file) => {
    ${options.on && !options.workflow ? `if (file.path !== ${JSON.stringify(options.on)}) return;` : ""}
    const root = parse(file).root();
    const model = react(${options.options ?? ""});
    const { ${HELPERS.join(", ")} } = model;
    ${body}
  }`;
  const source = `
import { parse, symbols } from "codemod/ast-grep";
import { commitChanges${options.workflow ? ", forEachFile, step" : ""} } from "codemod/workflow";
import { react } from ${JSON.stringify(model)};

${options.workflow
    ? `export default async () => { await step("model", forEachFile(${JSON.stringify(options.on ?? "**/*.{ts,tsx}")}, ${callback})); };`
    : `export default ${callback};`}
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const target = { "package.json": REACT_19, ...files };
  if (options.workflow) return runWorkflow(path, { target, host: "quickjs" });
  const language = Object.keys(files).some((f) => f.endsWith(".tsx")) ? "tsx" : "typescript";
  return runCallback(path, { target, language });
}

/** What the callback returned for `path`. */
export function output(run: CallbackRun, path?: string): unknown {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  const found = path ? run.outputs.find((o) => o.file === path) : run.outputs[0];
  return found?.data;
}

/** Why the callback failed on `path`. */
export function failure(run: Run, path?: string): string {
  if (!("failures" in run)) {
    if (run.ok) throw new Error(`expected a failure, got changes ${JSON.stringify(run.changes)}`);
    return run.error ?? "";
  }
  const found = path ? run.failures.find((f) => f.path === path) : run.failures[0];
  if (!found) throw new Error(`expected a failure, got outputs ${JSON.stringify(run.outputs)}`);
  return found.error;
}

const HELPERS = [
  "versionOf",
  "apiOf",
  "findComponents",
  "componentOf",
  "isComponent",
  "findCustomHooks",
  "findHookCalls",
  "findState",
  "findEffects",
  "findMemos",
  "findRefs",
  "findContexts",
  "contextOf",
  "findContextUses",
  "propsOf",
  "findElements",
  "findAttributes",
  "declarationOf",
  "usagesOf",
  "renameProp",
  "removeProp",
  "addAttribute",
  "renameComponent",
  "setDependencies",
  "migrateForwardRef",
  "migrateContextProvider",
  "migrateUseContext",
  "migrateUseFormState",
  "migrateRender",
  "migrateDefaultProps",
  "removePropTypes",
  "migrateTestUtilsAct",
  "pruneImports",
];

/** The files the run changed, with their new text; fails with the callback's errors. */
export function changes(run: Run): Record<string, string | null> {
  if (!("failures" in run)) {
    if (!run.ok) throw new Error(run.error ?? run.status);
    return { ...run.changes };
  }
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return { ...run.changes };
}
