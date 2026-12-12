/** Runs migrateFile on one file of a target through the real engine (quickjs) and returns the file's new text. */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

function workflowFile(entry: string, language: string): string {
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("migrate", forEachFile({ include: ${JSON.stringify(entry)}, language: ${JSON.stringify(language)} }, (file) => {
    const result = migrateFile(parse(file).root());
    commitChanges(result.changes);
    return { migrated: result.migrated, flagged: result.flagged };
  }));
  return outputs[0] ?? null;
}
`;
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  return path;
}

/** The file's text after migrateFile (its input when nothing changed). */
export async function migrate(target: FileTree, entry: string): Promise<string> {
  const language = /\.(ts|mts|cts)$/.test(entry) ? "typescript" : "tsx";
  const result = await runWorkflow(workflowFile(entry, language), { target, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  const changed = result.changes[entry];
  return typeof changed === "string" ? changed : (target[entry] as string);
}

/** Every file under `root`, by path relative to it, hidden files included. */
export function readTree(root: string): Record<string, string> {
  const tree: Record<string, string> = {};
  const visit = (path: string, rel: string) => {
    for (const name of readdirSync(path)) {
      const full = join(path, name);
      const key = rel ? `${rel}/${name}` : name;
      if (statSync(full).isDirectory()) visit(full, key);
      else tree[key] = readFileSync(full, "utf8");
    }
  };
  visit(root, "");
  return tree;
}
