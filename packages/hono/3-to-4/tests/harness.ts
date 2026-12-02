import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assertTree, runCallback, runWorkflow } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
let count = 0;

/** A package.json declaring Hono 3. */
export const HONO_3 = { "package.json": JSON.stringify({ dependencies: { hono: "^3.12.12" } }) };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { hono as hono3 } from "@codemod-models/hono-3";
import { hono as hono4 } from "@codemod-models/hono-4";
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

/** A package.json declaring Hono 4. */
export const HONO_4 = { "package.json": JSON.stringify({ dependencies: { hono: "^4.6.0" } }) };

/** Run `body` (with `root`, `hono3`, `hono4` and `migration` in scope) on each .ts file of a project (Hono 3 unless `files` has a package.json); returns what it returned, by file. */
export async function read(body: string, files: Record<string, string>): Promise<Record<string, unknown>> {
  const run = await runCallback(callbackFile(body), { target: { ...HONO_3, ...files }, language: "typescript" });
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return Object.fromEntries(run.outputs.map((o) => [o.file, o.data]));
}

/** Run `body` and return the error each file failed with. */
export async function failures(body: string, files: Record<string, string>): Promise<string[]> {
  const run = await runCallback(callbackFile(body), { target: { ...HONO_3, ...files }, language: "typescript" });
  return run.failures.map((f) => f.error);
}

/** Run the migration's workflow on a Hono 3 project with `before`, and compare the files it leaves with `after`. */
export async function migrates(before: Record<string, string>, after: Record<string, string>): Promise<void> {
  const target = { ...HONO_3, ...before };
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  assertTree(run, { ...target, ...after });
}

/** The workflow's run on a Hono 3 project with `before`: its files and what it logged. */
export async function runOn(before: Record<string, string>) {
  return runWorkflow(WORKFLOW, { host: "quickjs", target: { ...HONO_3, ...before } });
}
