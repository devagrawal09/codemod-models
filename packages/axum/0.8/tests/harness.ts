// Runs a function as a workflow step in the codemod CLI, on an inline target.
// The function's source becomes the step, so a test reads as the codemod it
// checks. It sees the names imported below and its `params`, nothing else.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type JsonValue, type WorkflowRun } from "codemod/testing";

const MODEL = fileURLToPath(new URL("../src/index.ts", import.meta.url));

const PRELUDE = `
import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { axum } from ${JSON.stringify(MODEL)};
`;

// Inside the step: files.read outside one is a build error.
const HELPERS = `const parseFile = (path) => parse({ path, text: files.read(path), language: "rust" });`;

type Step = (params: any) => unknown;

async function run(fn: Step, target: FileTree, params: Record<string, JsonValue>): Promise<WorkflowRun> {
  const dir = mkdtempSync(join(tmpdir(), "axum-0.8-model-test-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(
      workflow,
      `${PRELUDE}\nexport default async function main({ params }) {\n  return step("test", () => {\n    ${HELPERS}\n    return (${fn.toString()})(params);\n  });\n}\n`,
    );
    writeFileSync(join(dir, "codemod.yaml"), `schema_version: "1.0"\nname: axum-08-model-test\nversion: 0.0.0\nworkflow: workflow.ts\n`);
    return await runWorkflow(workflow, { target, params, host: "quickjs" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What `fn` returns, run as a step on `target`. Throws the step's error. */
export async function inStep<T>(fn: (params: any) => T, target: FileTree, params: Record<string, JsonValue> = {}): Promise<T> {
  const result = await run(fn, target, params);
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

/** A crate on Axum `version` (default "0.8") with these files; `deps` adds Cargo.toml lines. */
export function project(files: FileTree, version = "0.8", deps = ""): FileTree {
  return { "Cargo.toml": `[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\naxum = "${version}"\n${deps}`, ...files };
}
