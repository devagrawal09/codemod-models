// Runs a snippet against a target through the real engine (quickjs), in one
// step. In the snippet: `es` is eslint(options), `model` the package's exports, `parse` and `files` are
// codemod's; `entry`, when given, is parsed as `root`.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

export const ESLINT9 = JSON.stringify({ devDependencies: { eslint: "^9.39.0" } });

function workflowFile(body: string, mode: "query" | "edit", options: object, entry: string | null): string {
  const source = `import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { commitChanges, step } from "codemod/workflow";
import * as model from "../../src/index.ts";

export default async function main() {
  return await step("snippet", () => {
    const es = model.eslint(${JSON.stringify(options)});
    const entry = ${JSON.stringify(entry)};
    const root: any = entry ? parse({ text: files.read(entry), path: entry }, { language: /\\.[cm]?ts$/.test(entry) ? "typescript" : "tsx" }).root() : null;
    const result: any = (() => {
${body}
    })();
    ${mode === "edit" ? "commitChanges(result);\n    return true;" : "return { result };"}
  });
}
`;
  const name = createHash("sha1").update(source).digest("hex").slice(0, 12);
  const path = `${dir}${name}.ts`;
  writeFileSync(path, source);
  return path;
}

async function run(target: FileTree, body: string, mode: "query" | "edit", options: object, entry: string | null) {
  return runWorkflow(workflowFile(body, mode, options, entry), { target, host: "quickjs" });
}

function failure(result: Awaited<ReturnType<typeof run>>): string | null {
  if (result.ok) return null;
  return result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed";
}

/** What the snippet returns (JSON). */
export async function query(target: FileTree, body: string, options: object = {}, entry: string | null = null): Promise<any> {
  const result = await run(target, body, "query", options, entry);
  const why = failure(result);
  if (why) throw new Error(why);
  return (result.output as any)?.result;
}

/** The files the snippet's returned changes write, create (text) and remove (null). */
export async function edit(target: FileTree, body: string, options: object = {}, entry: string | null = null): Promise<Record<string, string | null>> {
  const result = await run(target, body, "edit", options, entry);
  const why = failure(result);
  if (why) throw new Error(why);
  return { ...result.changes };
}

/** The error the snippet throws. */
export async function error(target: FileTree, body: string, options: object = {}): Promise<string> {
  return failure(await run(target, body, "query", options, null)) ?? "(no error)";
}
