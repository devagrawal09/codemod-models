import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

/** An app on TanStack Query 5 (React unless `deps` say otherwise) with these files. */
export function app(files: Tree, deps: Record<string, string> = { "@tanstack/react-query": "^5.90.0" }): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/** Parses a file of the target inside a step. */
export const PARSE = `const parseFile = (path) => parse({ text: files.read(path), path }).root();`;

/** Runs `body` in a function step with `tanstackQuery`, `parse`, `files` and `commitChanges` in scope; `body` returns the step's result. */
export async function inStep(target: Tree, body: string): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { tanstackQuery } from ${JSON.stringify(join(PACKAGE, "src/index.ts"))};
export default async function main() {
  return await step("model", () => {
${PARSE}
${body}
  });
}
`,
  );
  const run = await runWorkflow(join(dir, "workflow.ts"), { host: "quickjs", target });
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
