import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

/** A React app on TanStack Router 1.x with these files. */
export function app(files: Tree, deps: Record<string, string> = { "@tanstack/react-router": "^1.130.0", react: "^19.1.0" }): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/**
 * Runs `body` inside a function step of a workflow on `target`, with
 * `tanstackReactRouter` and `codemod/*` in scope, through the codemod CLI.
 * `body` returns the step's result.
 */
export async function inStep(target: Tree, body: string, bare = false): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { symbols } from "codemod/semantic";
import { tanstackReactRouter, importStatement, ADAPTER } from "${bare ? "@codemod-models/tanstack-react-router-1" : "../../src/index.ts"}";
export default async function main() {
  const result = await step("model", () => {
${body}
  });
  return result;
}
`,
  );
  // Without a codemod.yaml saying engine 2.2, the CLI runs the workflow in its 2.1 compatibility mode.
  writeFileSync(join(dir, "codemod.yaml"), `schema_version: "1.0"\nname: model-test\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n`);
  const run = await runWorkflow(join(dir, "workflow.ts"), { host: "quickjs", target });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}
