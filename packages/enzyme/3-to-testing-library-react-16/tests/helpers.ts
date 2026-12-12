// Runs migrateFile on one file of a target through the real engine
// (quickjs, with semantic analysis) and returns the file's new text; runs
// workflow.ts on a whole tree.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

/** A React 18 package on Enzyme 3, as the fixtures run in. */
export const ENZYME3 = JSON.stringify({
  devDependencies: { enzyme: "^3.11.0", "@cfaester/enzyme-adapter-react-18": "^0.8.0", react: "^18.3.1", "react-dom": "^18.3.1", jest: "^29.7.0" },
});

function workflowFile(entry: string, language: string): string {
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateFile } from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("migrate", forEachFile({ include: ${JSON.stringify(entry)}, language: ${JSON.stringify(language)} }, (file) => {
    const result = migrateFile(parse(file).root());
    commitChanges(result.changes);
    return { left: result.left, reasons: result.reasons, migrated: result.migrated };
  }));
  return outputs[0] ?? null;
}
`;
  const name = createHash("sha1").update(source).digest("hex").slice(0, 12);
  const path = `${dir}${name}.ts`;
  writeFileSync(path, source);
  return path;
}

/** The file's text after migrateFile (its input when nothing changed), why Enzyme was left, and whether anything moved. */
export async function migrate(target: FileTree, entry: string): Promise<{ text: string; left: string | null; reasons: string[]; migrated: boolean }> {
  const language = /\.(ts|mts|cts)$/.test(entry) ? "typescript" : "tsx";
  const result = await runWorkflow(workflowFile(entry, language), { target, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  const changed = result.changes[entry];
  const output = (result.output as any) ?? {};
  return { text: typeof changed === "string" ? changed : (target[entry] as string), left: output.left ?? null, reasons: output.reasons ?? [], migrated: !!output.migrated };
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

const workflow = new URL("../workflow.ts", import.meta.url);

/** workflow.ts on a tree: the tree after, and the run's output. */
export async function run(target: Record<string, string>): Promise<{ tree: Record<string, string>; output: any }> {
  const result = await runWorkflow(workflow, { target: target as FileTree, host: "quickjs" });
  if (!result.ok) throw new Error(result.error ?? result.steps.find((s) => s.error)?.error ?? "run failed");
  return { tree: apply(target, result.changes as Record<string, string | null>), output: result.output };
}
