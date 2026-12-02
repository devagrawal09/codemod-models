// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a forEachFile callback over the target's .vue, .js and .ts
// files with `root`, `file`, `commitChanges` and every migrate helper in
// scope. A workflow, not runCallback: no language owns .vue files.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runWorkflow, type FileTree } from "codemod/testing";

import * as migration from "../src/index.ts";

const dir = fileURLToPath(new URL("./.workflows/", import.meta.url));
const entry = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const VUEX_3 = JSON.stringify({ dependencies: { vue: "^2.7.16", vuex: "^3.6.2" } });

const HELPERS = Object.keys(migration).filter((k) => typeof (migration as Record<string, unknown>)[k] === "function");

export interface Run {
  outputs: Record<string, unknown>;
  failures: Record<string, string>;
  changes: Record<string, string | null>;
}

export async function run(body: string, files: FileTree): Promise<Run> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { ${HELPERS.join(", ")} } from ${JSON.stringify(entry)};

function languageOf(path) {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

export default async function main() {
  const r = await step("test", forEachFile({ include: ["**/*.{vue,js,jsx,ts,tsx,mjs}"], exclude: ["**/node_modules/**"] }, (file) => {
    try {
      const root = parse(file, { language: languageOf(file.path) }).root();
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
  const r = await runWorkflow(path, { host: "quickjs", target: { "package.json": VUEX_3, ...files } });
  if (r.error) throw r.error;
  const outputs: Record<string, unknown> = {};
  const failures: Record<string, string> = {};
  for (const item of (r.output ?? []) as { path: string; value?: unknown; error?: string }[]) {
    if (item.error !== undefined) failures[item.path] = item.error;
    else outputs[item.path] = item.value;
  }
  return { outputs, failures, changes: r.changes as Record<string, string | null> };
}

/** `path`'s text after `commitChanges(migrateFile(root))` on every file. */
export async function migrated(files: FileTree, path = Object.keys(files)[0]): Promise<string> {
  const r = await run(`commitChanges(migrateFile(root));`, files);
  if (r.failures[path]) throw new Error(r.failures[path]);
  return r.changes[path] ?? (files[path] as string);
}

/** What findManualSteps returns for `path`, as `line: api` strings. */
export async function manual(files: FileTree, path = Object.keys(files)[0]): Promise<string[]> {
  const r = await run(`return findManualSteps(root).map((m) => m.line + ": " + m.api);`, files);
  if (r.failures[path]) throw new Error(r.failures[path]);
  return (r.outputs[path] as string[] | undefined) ?? [];
}
