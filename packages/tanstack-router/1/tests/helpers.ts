import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

/** A React app on TanStack Router 1.x with these files. */
export function app(files: Tree, deps: Record<string, string> = { "@tanstack/react-router": "^1.130.0" }): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/**
 * Runs `body` inside a function step of a workflow on `target`, with
 * `tanstackRouter` and `codemod/*` in scope, through the codemod CLI.
 * `body` returns the step's result.
 */
export async function inStep(target: Tree, body: string, workflowBody = "", capabilities: ("child_process" | "fs" | "fetch")[] = []): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { tanstackRouter } from ${JSON.stringify(join(PACKAGE, "src/index.ts"))};
import { generateRouteTrees } from ${JSON.stringify(join(PACKAGE, "src/tree.ts"))};
export default async function main() {
  const result = await step("model", () => {
${body}
  });
${workflowBody}
  return result;
}
`,
  );
  const run = await runWorkflow(join(dir, "workflow.ts"), { host: "quickjs", target, capabilities });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}

/** Like `inStep`, but returns the error the step threw. */
export async function stepError(target: Tree, body: string): Promise<string> {
  try {
    await inStep(target, body);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("the step succeeded");
}
