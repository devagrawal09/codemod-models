import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assertTree, runCallback, runWorkflow } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
let count = 0;

/** A package.json declaring Zustand 4. */
export const ZUSTAND_4 = { "package.json": JSON.stringify({ dependencies: { react: "^18.3.0", zustand: "^4.5.7" } }) };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { zustand as zustand4 } from "@codemod-models/zustand-4";
import * as migration from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
  const result = (() => {
${body}
  })();
  if (result && result.commit) { commitChanges(result.commit); return undefined; }
  return result;
}
`,
  );
  return file;
}

/** Run `body` (with `root`, `zustand4` and `migration` in scope) on each .tsx file of a Zustand 4 project; returns what it returned, by file. */
export async function read(body: string, files: Record<string, string>): Promise<Record<string, unknown>> {
  const run = await runCallback(callbackFile(body), { target: { ...ZUSTAND_4, ...files }, language: "tsx" });
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return Object.fromEntries(run.outputs.map((o) => [o.file, o.data]));
}

/** Run `body` and return the error each file failed with. */
export async function failures(body: string, files: Record<string, string>): Promise<string[]> {
  const run = await runCallback(callbackFile(body), { target: { ...ZUSTAND_4, ...files }, language: "tsx" });
  return run.failures.map((f) => f.error);
}

/** Run the migration's workflow on a Zustand 4 project with `before`, and compare the files it leaves with `after`. */
export async function migrates(before: Record<string, string>, after: Record<string, string>): Promise<void> {
  const target = { ...ZUSTAND_4, ...before };
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  assertTree(run, { ...target, ...after });
}
