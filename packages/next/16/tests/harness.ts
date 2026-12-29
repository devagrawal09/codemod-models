// Runs a function as a workflow step in the codemod CLI, on an inline target.
// The function's source becomes the step, so a test reads as the codemod it
// checks. It sees the names imported below and its `params`, nothing else.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type JsonValue, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));

const PRELUDE = `
import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { symbols, entryPoints } from "codemod/semantic";
import { files } from "codemod/files";
import { next, turbopackAliasFacts } from "../src/index.ts";
`;

// Inside the step: files.read outside one is a build error.
const HELPERS = `const parseFile = (path) => parse({ path, text: files.read(path), language: path.endsWith(".tsx") ? "tsx" : "typescript" });`;

type Step = (params: any) => unknown;

async function run(fn: Step, target: FileTree, params: Record<string, JsonValue>, bare = false): Promise<WorkflowRun> {
  const dir = mkdtempSync(join(PACKAGE, ".model-test-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(
      workflow,
      `${bare ? PRELUDE.replace("../src/index.ts", "@codemod-models/next-16") : PRELUDE}\nexport default async function main({ params }) {\n  return step("test", () => {\n    ${HELPERS}\n    return (${fn.toString()})(params);\n  });\n}\n`,
    );
    writeFileSync(join(dir, "codemod.yaml"), `schema_version: "1.0"\nname: next-16-model-test\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n`);
    return await runWorkflow(workflow, { target, params, host: "quickjs" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What `fn` returns, run as a step on `target`. Throws the step's error. */
export async function inStep<T>(fn: (params: any) => T, target: FileTree, params: Record<string, JsonValue> = {}, bare = false): Promise<T> {
  const result = await run(fn, target, params, bare);
  if (result.status !== "succeeded") throw new Error(result.steps.at(-1)?.error ?? result.error ?? result.status);
  return result.steps.at(-1)!.result as T;
}

/** The error `fn` throws as a step on `target`. Fails when it doesn't throw. */
export async function errorOf(fn: (params: any) => unknown, target: FileTree, params: Record<string, JsonValue> = {}): Promise<string> {
  const result = await run(fn, target, params);
  if (result.status === "succeeded") throw new Error(`expected the step to throw; it returned ${JSON.stringify(result.steps.at(-1)?.result)}`);
  return result.steps.at(-1)?.error ?? result.error ?? "";
}

/** The files `fn` changed (new text, or null for removed), run as a step on `target`. */
export async function changesOf(fn: (params: any) => unknown, target: FileTree, params: Record<string, JsonValue> = {}): Promise<Record<string, string | null>> {
  const result = await run(fn, target, params);
  if (result.status !== "succeeded") throw new Error(result.steps.at(-1)?.error ?? result.error ?? result.status);
  return { ...result.changes };
}

/** A Next.js app on `range` (default ^16.0.0) with these files. */
export function app(files: FileTree, range = "^16.0.0"): FileTree {
  return { "package.json": JSON.stringify({ name: "web", dependencies: { next: range, react: "^19.0.0" } }), ...files };
}
