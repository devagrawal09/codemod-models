// Runs migrateFile on one file of a target through the real engine
// (quickjs, with semantic analysis) and returns the file's new text.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

export const MOCHA10 = JSON.stringify({ devDependencies: { mocha: "^10.8.2", chai: "^4.5.0", sinon: "^19.0.5" } });

function workflowFile(entry: string, language: string): string {
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("migrate", forEachFile({ include: ${JSON.stringify(entry)}, language: ${JSON.stringify(language)} }, (file) => {
    const result = migrateFile(parse(file).root());
    commitChanges(result.changes);
    return { left: result.left };
  }));
  return outputs[0] ?? null;
}
`;
  const name = createHash("sha1").update(source).digest("hex").slice(0, 12);
  const path = `${dir}${name}.ts`;
  writeFileSync(path, source);
  return path;
}

/** The file's text after migrateFile (its input when nothing changed), and the reason it was left for you. */
export async function migrate(target: FileTree, entry: string): Promise<{ text: string; left: string | null }> {
  const language = /\.(ts|mts|cts)$/.test(entry) ? "typescript" : "tsx";
  const result = await runWorkflow(workflowFile(entry, language), { target, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  const changed = result.changes[entry];
  return { text: typeof changed === "string" ? changed : (target[entry] as string), left: (result.output as any)?.left ?? null };
}

/** The result of applying a run's changes to a tree. */
export function apply(input: Record<string, string>, changes: Record<string, string | null | undefined>): Record<string, string> {
  const out = { ...input };
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) delete out[path];
    else if (typeof text === "string") out[path] = text;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** workflow.ts on a tree: the tree after, and the run's output. */
export async function run(target: Record<string, string>) {
  const result = await runWorkflow(new URL("../workflow.ts", import.meta.url), { target: target as FileTree, host: "quickjs" });
  assert.ok(result.ok, result.error ?? result.steps.find((s) => s.error)?.error ?? undefined);
  return { tree: apply(target, result.changes as Record<string, string | null>), output: result.output as any };
}
