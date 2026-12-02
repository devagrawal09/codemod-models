import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assertTree, runCallback, runWorkflow } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
let count = 0;

/** A Cargo.toml for a crate on Axum 0.7, with `deps` as more [dependencies] lines. */
export function manifest(deps = ""): string {
  return `[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\naxum = "0.7"\n${deps}`;
}

export const AXUM_07 = { "Cargo.toml": manifest() };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { axum as axum07 } from "@codemod-models/axum-0.7";
import * as migration from "../../src/index.ts";
export default function (file) {
  const root = parse(file, { language: "rust" }).root();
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

/** Run `body` (with `root`, `axum07` and `migration` in scope) on each .rs file of a crate on Axum 0.7; returns what it returned, by file. */
export async function read(body: string, files: Record<string, string>): Promise<Record<string, unknown>> {
  const run = await runCallback(callbackFile(body), { target: { ...AXUM_07, ...files }, language: "rust" });
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return Object.fromEntries(run.outputs.map((o) => [o.file, o.data]));
}

/** Run the migration's workflow on an Axum 0.7 crate with `before`, and compare the files it leaves with `after`. */
export async function migrates(before: Record<string, string>, after: Record<string, string>, params: Record<string, string> = {}): Promise<void> {
  const target = { ...AXUM_07, ...before };
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target, params });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  assertTree(run, { ...target, "Cargo.toml": AXUM_08, ...after });
}

/** The default manifest after the migration. */
export const AXUM_08 = manifest().replace('axum = "0.7"', 'axum = "0.8"');

/** The workflow's run on an Axum 0.7 crate with `before`: its files and what it logged. */
export async function runOn(before: Record<string, string>, params: Record<string, string> = {}) {
  return runWorkflow(WORKFLOW, { host: "quickjs", target: { ...AXUM_07, ...before }, params });
}
