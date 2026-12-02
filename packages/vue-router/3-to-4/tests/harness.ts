// Runs the migration on files written in the test, through the real engine:
// a workflow whose forEachFile step calls migrate() on each .vue, .js and
// .ts file (runCallback selects files by language, and no language owns .vue).

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.workflows/", import.meta.url));
const entry = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const VUE_ROUTER_3 = JSON.stringify({ dependencies: { vue: "^2.7.16", "vue-router": "^3.6.5" } });

export interface Migrated {
  /** Each file's text after the migration (unchanged files as given). */
  files: Record<string, string>;
  /** What the migration left for a person, as `file:line: api: what to do`. */
  left: string[];
}

export async function migrateFiles(files: FileTree, options: Record<string, string> = {}): Promise<Migrated> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { describe, migrate } from ${JSON.stringify(entry)};

function languageOf(path) {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

export default async function main() {
  const r = await step("migrate", forEachFile({ include: ["**/*.{vue,js,jsx,ts,tsx}"], exclude: ["**/node_modules/**"] }, (file) => {
    const root = parse(file, { language: languageOf(file.path) }).root();
    const { changes, leftForYou } = migrate(root, ${JSON.stringify(options)});
    commitChanges(changes);
    return leftForYou.map(describe);
  }));
  return r.outputs.flat();
}
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const r = await runWorkflow(path, { host: "quickjs", target: { "package.json": VUE_ROUTER_3, ...files } });
  if (r.error) throw new Error(r.error);
  const out: Record<string, string> = {};
  for (const [name, text] of Object.entries(files)) out[name] = (r.changes as Record<string, string | null>)[name] ?? (text as string);
  return { files: out, left: (r.output ?? []) as string[] };
}

/** One file's text after the migration. */
export async function migrated(path: string, text: string, options: Record<string, string> = {}): Promise<string> {
  return (await migrateFiles({ [path]: text }, options)).files[path];
}

/** What the migration leaves for a person in one file. */
export async function leftFor(path: string, text: string): Promise<string[]> {
  return (await migrateFiles({ [path]: text })).left;
}
