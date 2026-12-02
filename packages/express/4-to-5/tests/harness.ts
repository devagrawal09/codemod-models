import { fileURLToPath } from "node:url";
import { assertTree, runWorkflow } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** package.json on Express 4, and what the workflow bumps it to. */
export const EXPRESS_4 = { "package.json": JSON.stringify({ dependencies: { express: "^4.21.2" } }) };
export const EXPRESS_5 = { "package.json": JSON.stringify({ dependencies: { express: "^5.1.0" } }) };

/** The workflow's run on an Express 4 project with `before` (and a package.json on Express 4 unless `before` has one). */
export async function runOn(before: Record<string, string>, params?: Record<string, string>) {
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target: { ...EXPRESS_4, ...before }, ...(params ? { params } : {}) });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}

/** Run the workflow on an Express 4 project with `before`, and compare every file it leaves with `after` (package.json bumped unless `after` has one). */
export async function migrates(before: Record<string, string>, after: Record<string, string>, params?: Record<string, string>): Promise<void> {
  const run = await runOn(before, params);
  assertTree(run, { ...EXPRESS_4, ...before, ...EXPRESS_5, ...after });
}

/** What the workflow left for a person, with the file paths cut to the target's. */
export async function leftOn(before: Record<string, string>): Promise<string[]> {
  const run = await runOn(before);
  const left = (run.output as { leftForYou: string[] }).leftForYou;
  return left.map((line) => line.replace(/^.*?\/(?=[^/:]+:\d+:)/, ""));
}
