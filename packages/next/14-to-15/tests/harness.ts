// Runs a function as a workflow step in the codemod CLI, on an inline target.
// The function's source becomes the step, so a test reads as the codemod it
// checks. It sees the names imported below and its `params`, nothing else.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type JsonValue, type WorkflowRun } from "codemod/testing";

const MIGRATION = fileURLToPath(new URL("../src/index.ts", import.meta.url));
const NEXT_14 = fileURLToPath(import.meta.resolve("@codemod-models/next-14"));
const NEXT_15 = fileURLToPath(import.meta.resolve("@codemod-models/next-15"));

const PRELUDE = `
import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { next as next14 } from ${JSON.stringify(NEXT_14)};
import { next as next15 } from ${JSON.stringify(NEXT_15)};
import { migrateRequestApis, requestApiTodo } from ${JSON.stringify(MIGRATION)};
`;

// Inside the step: files.read outside one is a build error.
const HELPERS = `const parseFile = (path) => parse({ path, text: files.read(path), language: path.endsWith(".tsx") ? "tsx" : "typescript" });`;

type Step = (params: any) => unknown;

async function run(fn: Step, target: FileTree, params: Record<string, JsonValue>): Promise<WorkflowRun> {
  const dir = mkdtempSync(join(tmpdir(), "next-14-to-15-test-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(
      workflow,
      `${PRELUDE}\nexport default async function main({ params }) {\n  return step("test", () => {\n    ${HELPERS}\n    return (${fn.toString()})(params);\n  });\n}\n`,
    );
    writeFileSync(join(dir, "codemod.yaml"), `schema_version: "1.0"\nname: next-14-to-15-test\nversion: 0.0.0\nworkflow: workflow.ts\n`);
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

/** A Next.js app on `range` (default ^14.0.0, the major it migrates from) with these files. */
export function app(files: FileTree, range = "^14.0.0"): FileTree {
  return { "package.json": JSON.stringify({ name: "web", dependencies: { next: range, react: "^18.2.0" } }), ...files };
}

/**
 * What the workflow does to one file of an app: `{ text }` when
 * `migrateRequestApis` changes the file, `{ unchanged: true }` when it leaves
 * it, and `{ text, left }` when it throws: `left` is the error the workflow
 * lists as left for you, `text` the file with `requestApiTodo`'s comment.
 */
export async function migrated(path: string, text: string): Promise<{ text: string; left?: string } | { unchanged: true }> {
  const result = await run(
    (p) => {
      const root = parseFile(p.path).root();
      try {
        commitChanges(migrateRequestApis(root));
        return null;
      } catch (error) {
        commitChanges(requestApiTodo(root, String(error)));
        return String(error);
      }
    },
    app({ [path]: text }),
    { path },
  );
  if (result.status !== "succeeded") throw new Error(result.steps.at(-1)?.error ?? result.error ?? result.status);
  const left = result.steps.at(-1)!.result as string | null;
  const out = result.changes[path];
  if (left) return { text: out ?? text, left };
  return out === undefined || out === text ? { unchanged: true } : { text: out ?? "" };
}
