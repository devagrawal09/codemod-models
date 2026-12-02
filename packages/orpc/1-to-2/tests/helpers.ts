import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

export const V1 = { "@orpc/server": "^1.17.3", "@orpc/client": "^1.17.3" };

/** An app on oRPC 1 with these files. */
export function app(files: Tree, deps: Record<string, string> = V1): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }, null, 2) + "\n", ...files };
}

/**
 * Runs `body` in a function step with the migrate helpers (`m`), the oRPC 1
 * and 2 models (`orpc1`, `orpc2`), `file(path)` (the parsed file),
 * `commitChanges` and `dependencies` in scope; `body` returns the step's result.
 */
export async function inStep(target: Tree, body: string): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { dependencies } from "codemod/deps";
import * as m from ${JSON.stringify(join(PACKAGE, "src/index.ts"))};
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { orpc as orpc2 } from "@codemod-models/orpc-2";
export default async function main() {
  return await step("migrate", () => {
    const file = (path) => parse({ text: files.read(path), path }).root();
${body}
  });
}
`,
  );
  const run = await runWorkflow(join(dir, "workflow.ts"), { host: "quickjs", target });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}

/** Runs one migrate helper on `path` and commits its edits; the step returns its report. */
export async function migrate(target: Tree, helper: string, path = "src/a.ts", extra = ""): Promise<{ run: WorkflowRun; text: string | null; manual: string[]; packages: string[] }> {
  const run = await inStep(target, `const r = m.${helper}(file(${JSON.stringify(path)})${extra});
    commitChanges(r.changes);
    return { manual: r.manual, packages: r.packages };`);
  const result = run.step("migrate").result as { manual: string[]; packages: string[] };
  return { run, text: run.changes[path] ?? null, ...result };
}
