import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

/** Dependencies of a Solid Start app at `version`. */
export function startDeps(version = "^1.170.20"): Record<string, string> {
  return { "@tanstack/solid-start": version, "@tanstack/solid-router": "^1.170.0", "solid-js": "^1.9.0" };
}

/** A Solid Start app with these files. */
export function app(files: Tree, deps: Record<string, string> = startDeps()): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/**
 * Runs `body` inside a function step of a workflow on `target`, with
 * `tanstackSolidStart` and `codemod/*` in scope, through the codemod CLI.
 * `body` returns the step's result.
 */
export async function inStep(target: Tree, body: string): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { tanstackSolidStart, apisFor, vitePlugins, MODULES, ADAPTER } from ${JSON.stringify(join(PACKAGE, "src/index.ts"))};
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
