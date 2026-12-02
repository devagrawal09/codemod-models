// Runs the migration on files written in the test, through the real engine.

import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

import { runWorkflow, type FileTree } from "codemod/testing";

export const VUE_2 = JSON.stringify({ dependencies: { vue: "^2.7.16" } });

const dir = fileURLToPath(new URL("./.workflows/", import.meta.url));
const migration = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export interface Result {
  /** New text by path (null for a deleted file). */
  changes: Record<string, string | null>;
  /** Steps left for a person, as `path:line: api: reason`. */
  manual: string[];
}

/** Migrates the files (each file on its own, with `models` for parents of moved v-models). */
export async function migrate(files: FileTree, models: Record<string, { prop: string; event: string }> = {}): Promise<Result> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from ${JSON.stringify(migration)};

function languageOf(path) {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

export default async function main() {
  const r = await step("migrate", forEachFile({ include: ["**/*.{vue,js,ts,tsx,jsx}"], exclude: ["**/node_modules/**"] }, (file) => {
    const root = parse(file, { language: languageOf(file.path) }).root();
    const { edits, manual } = migrateFile(root, { models: ${JSON.stringify(models)} });
    commitChanges(edits);
    return manual.map((s) => s.path + ":" + s.line + ": " + s.api + ": " + s.reason);
  }));
  return r.outputs.flat();
}
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  // Test files run in parallel and share this file: write it whole, once.
  if (!existsSync(path)) {
    const temp = `${path}.${process.pid}.tmp`;
    writeFileSync(temp, source);
    renameSync(temp, path);
  }
  const r = await runWorkflow(path, { host: "quickjs", target: { "package.json": VUE_2, ...files } });
  if (r.error) throw r.error;
  return { changes: r.changes as Record<string, string | null>, manual: (r.output ?? []) as string[] };
}

/** The one file's new text (unchanged text when the migration left it alone). */
export async function after(path: string, text: string, models?: Record<string, { prop: string; event: string }>): Promise<string> {
  const r = await migrate({ [path]: text }, models);
  return r.changes[path] ?? text;
}
