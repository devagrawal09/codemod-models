// Runs a few lines of a codemod, written in the test, through the real engine.
// `body` becomes a forEachFile callback over the target's .vue, .js and .ts
// files, with `root`, `file`, `commitChanges` and every model helper in
// scope. A workflow, not runCallback: runCallback selects files by language,
// and no language owns .vue.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runWorkflow, type FileTree } from "codemod/testing";

import * as model from "../src/index.ts";

const dir = fileURLToPath(new URL("./.workflows/", import.meta.url));
const entry = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const VUE_ROUTER_4 = JSON.stringify({ dependencies: { vue: "^3.5.0", "vue-router": "^4.5.0" } });

export interface RunOptions {
  /** Run on this file only. */
  on?: string;
  /** Options for `vueRouter()`, as source. */
  options?: string;
}

export interface Run {
  /** What the body returned, by file. */
  outputs: Record<string, unknown>;
  /** Why the body threw, by file. */
  failures: Record<string, string>;
  /** Files changed, with their new text. */
  changes: Record<string, string | null>;
}

const HELPERS = Object.keys(model.vueRouter({ checkVersion: false }));

export async function run(body: string, files: FileTree, options: RunOptions = {}): Promise<Run> {
  const source = `
import { parse } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vueRouter, liftEdits, spliceEdits } from ${JSON.stringify(entry)};

function languageOf(path) {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

export default async function main() {
  const r = await step("test", forEachFile({ include: ["**/*.{vue,js,jsx,ts,tsx,mjs}"], exclude: ["**/node_modules/**"] }, (file) => {
    ${options.on ? `if (file.path !== ${JSON.stringify(options.on)}) return;` : ""}
    try {
      const root = parse(file, { language: languageOf(file.path) }).root();
      const { ${HELPERS.join(", ")} } = vueRouter(${options.options ?? ""});
      const value = (() => { ${body} })();
      return value === undefined ? undefined : { path: file.path, value };
    } catch (error) {
      return { path: file.path, error: String(error && error.message || error) };
    }
  }));
  return r.outputs;
}
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const target = { "package.json": VUE_ROUTER_4, ...files };
  const r = await runWorkflow(path, { host: "quickjs", target });
  if (r.error) throw r.error;
  const outputs: Record<string, unknown> = {};
  const failures: Record<string, string> = {};
  for (const item of (r.output ?? []) as { path: string; value?: unknown; error?: string }[]) {
    if (item.error !== undefined) failures[item.path] = item.error;
    else outputs[item.path] = item.value;
  }
  return { outputs, failures, changes: r.changes as Record<string, string | null> };
}

/** What the body returned for `path` (or the one file). Throws with the failure if it threw. */
export async function read(body: string, files: FileTree, options: RunOptions = {}): Promise<unknown> {
  const r = await run(body, files, options);
  const path = options.on ?? Object.keys(files)[0];
  if (r.failures[path]) throw new Error(r.failures[path]);
  return r.outputs[path];
}

/** The new text of `path` (or the one file) after the body's `commitChanges`. */
export async function rewrite(body: string, files: FileTree, options: RunOptions = {}): Promise<string> {
  const r = await run(body, files, options);
  const path = options.on ?? Object.keys(files)[0];
  if (r.failures[path]) throw new Error(r.failures[path]);
  const changed = r.changes[path];
  return changed ?? (files[path] as string);
}

/** Why the body threw on `path` (or the one file). */
export async function failure(body: string, files: FileTree, options: RunOptions = {}): Promise<string> {
  const r = await run(body, files, options);
  const path = options.on ?? Object.keys(files)[0];
  if (!r.failures[path]) throw new Error(`expected a failure, got ${JSON.stringify(r.outputs[path])}`);
  return r.failures[path];
}
