/**
 * Runs a snippet against a target through the real engine (quickjs), in a forEachFile callback on the
 * target's `entry` file. In the snippet: `m` is the model's module namespace, `root` the entry's program node,
 * `file` the file.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

function workflowFile(entry: string, body: string, mode: "query" | "edit"): string {
  const language = /\.(ts|mts|cts)$/.test(entry) ? "typescript" : "tsx";
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import * as m from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("snippet", forEachFile({ include: ${JSON.stringify(entry)}, language: ${JSON.stringify(language)} }, (file) => {
    const root = parse(file).root();
    const result: any = (() => {
${body}
    })();
    ${mode === "edit" ? "commitChanges(result.filter(Boolean));\n    return true;" : "return { result };"}
  }));
  return outputs[0] ?? null;
}
`;
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  return path;
}

async function run(target: FileTree, entry: string, body: string, mode: "query" | "edit") {
  const result = await runWorkflow(workflowFile(entry, body, mode), { target, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  return result;
}

/** What the snippet returns (JSON). */
export async function query(target: FileTree, entry: string, body: string): Promise<any> {
  return ((await run(target, entry, body, "query")).output as any)?.result;
}

/** The entry's text after the edits the snippet returns. */
export async function edit(target: FileTree, entry: string, body: string): Promise<string> {
  const changed = (await run(target, entry, body, "edit")).changes[entry];
  return typeof changed === "string" ? changed : (target[entry] as string);
}
