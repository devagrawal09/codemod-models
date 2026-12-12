/**
 * Runs a snippet against a one-file target through the real engine (quickjs), in a forEachFile callback.
 * In the snippet: `rq` is this package's exports, `root` the file's root.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

function workflowFile(entry: string, body: string, mode: "query" | "edit"): string {
  const source = `import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import * as rq from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("snippet", forEachFile({ include: ${JSON.stringify(entry)}, language: "tsx" }, (file) => {
    const root = parse(file).root();
    const result: any = (() => {
${body}
    })();
    ${mode === "edit" ? "commitChanges(result);\n    return true;" : "return { result };"}
  }));
  return outputs[0] ?? null;
}
`;
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  return path;
}

async function run(code: string, body: string, mode: "query" | "edit") {
  const result = await runWorkflow(workflowFile("src/a.js", body, mode), { target: { "src/a.js": code }, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  return result;
}

/** What the snippet returns (JSON). */
export async function query(code: string, body: string): Promise<any> {
  return ((await run(code, body, "query")).output as any)?.result;
}

/** The file's text after the snippet's returned edits. */
export async function edit(code: string, body: string): Promise<string> {
  const result = await run(code, body, "edit");
  const changed = result.changes["src/a.js"];
  return typeof changed === "string" ? changed : code;
}
