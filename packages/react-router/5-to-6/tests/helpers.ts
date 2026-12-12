// Runs migrateFile on one file of a target through the real engine
// (quickjs, with semantic analysis) and returns the file's new text.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

export const RR5 = JSON.stringify({ dependencies: { "react-router-dom": "^5.3.4" } });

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
