// Runs a snippet against a target through the real engine (quickjs, with
// semantic analysis), in a forEachFile callback on the target's `entry` file.
// In the snippet: `vt` is vitest(options), `root` the entry's root.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

function workflowFile(entry: string, body: string, mode: "query" | "edit", options: object): string {
  const source = `import { parse } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vitest } from "@codemod-models/vitest-3";

export default async function main() {
  const { outputs } = await step("snippet", forEachFile({ include: ${JSON.stringify(entry)}, language: ${JSON.stringify(/\.(ts|mts|cts)$/.test(entry) ? "typescript" : "tsx")} }, (file) => {
    const root = parse(file).root();
    const vt = vitest(${JSON.stringify(options)});
    const result: any = (() => {
${body}
    })();
    ${mode === "edit" ? "commitChanges(result);\n    return true;" : "return { result };"}
  }));
  return outputs[0] ?? null;
}
`;
  const name = createHash("sha1").update(source).digest("hex").slice(0, 12);
  const path = `${dir}${name}.ts`;
  writeFileSync(path, source);
  return path;
}

async function run(target: FileTree, entry: string, body: string, mode: "query" | "edit", options: object) {
  return runWorkflow(workflowFile(entry, body, mode, options), { target, host: "quickjs" });
}

function failure(result: Awaited<ReturnType<typeof run>>): string | null {
  if (result.ok) return null;
  return result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed";
}

/** What the snippet returns (JSON). */
export async function query(target: FileTree, entry: string, body: string, options: object = {}): Promise<any> {
  const result = await run(target, entry, body, "query", options);
  const why = failure(result);
  if (why) throw new Error(why);
  return (result.output as any)?.result;
}

/** The files the snippet's returned changes write, create (text) and remove (null). */
export async function edit(target: FileTree, entry: string, body: string, options: object = {}): Promise<Record<string, string | null>> {
  const result = await run(target, entry, body, "edit", options);
  const why = failure(result);
  if (why) throw new Error(why);
  return { ...result.changes };
}

/** The error the snippet throws. */
export async function error(target: FileTree, entry: string, body: string, options: object = {}): Promise<string> {
  return failure(await run(target, entry, body, "query", options)) ?? "(no error)";
}

export const VITEST3 = JSON.stringify({ devDependencies: { vitest: "^3.2.4" } });
