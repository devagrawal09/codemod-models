// Fixture trees, and a run of migrateConfig on every legacy config of a tree
// (what Dot's jssg transform test does), through the real engine (quickjs).

import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

/** A directory's files, by relative path. */
export function tree(path: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(path).sort()) {
    const full = `${path}/${name}`;
    if (statSync(full).isDirectory()) Object.assign(out, tree(full, `${prefix}${name}/`));
    else out[prefix + name] = readFileSync(full, "utf8");
  }
  return out;
}

/** A tree with a run's changes applied, sorted. */
export function apply(input: Record<string, string>, changes: Record<string, string | null | undefined>): Record<string, string> {
  const out = { ...input };
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) delete out[path];
    else if (typeof text === "string") out[path] = text;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function transformFile(): string {
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateConfig } from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("migrate", forEachFile({ include: ["**/.eslintrc", "**/.eslintrc.{js,cjs,json,yml,yaml}"], exclude: ["**/node_modules/**"] }, (file) => {
    const language = file.path.endsWith(".json") ? "json" : /(^|\\/)\\.eslintrc(\\.ya?ml)?$/.test(file.path) ? "yaml" : "tsx";
    const result = migrateConfig(parse(file, { language }).root());
    commitChanges(result.changes);
    return { file: file.path, left: result.left, migrated: result.migrated };
  }));
  return outputs;
}
`;
  const name = createHash("sha1").update(source).digest("hex").slice(0, 12);
  const path = `${dir}${name}.ts`;
  writeFileSync(path, source);
  return path;
}

/** migrateConfig on every legacy config of `target`: the new tree and what each file reported. */
export async function migrate(target: Record<string, string>): Promise<{ tree: Record<string, string>; rows: { file: string; left: string | null; migrated: boolean }[] }> {
  const result = await runWorkflow(transformFile(), { target: target as FileTree, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  return { tree: apply(target, result.changes as Record<string, string | null>), rows: result.output as any };
}

/** workflow.ts on `target`. */
export async function runMigration(target: Record<string, string>): Promise<{ tree: Record<string, string>; output: any }> {
  const result = await runWorkflow(new URL("../workflow.ts", import.meta.url), { target: target as FileTree, host: "quickjs" });
  if (!result.ok) throw new Error(result.error ?? result.steps.find((s) => s.error)?.error ?? "run failed");
  return { tree: apply(target, result.changes as Record<string, string | null>), output: result.output };
}
