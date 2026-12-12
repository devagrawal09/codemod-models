/** Runs the helpers and the workflow through the real engine (quickjs). */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

const dir = fileURLToPath(new URL("./.generated/", import.meta.url));
mkdirSync(dir, { recursive: true });

function generated(source: string): string {
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  return path;
}

const CONVERT = generated(`import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { convertFile } from "../../src/index.ts";

export default async function main() {
  const { outputs } = await step("convert", forEachFile({ include: "**/*.js", language: "tsx" }, (file) => {
    const result = convertFile(parse(file).root());
    commitChanges(result.changes);
    return { converted: result.converted, reason: result.reason };
  }));
  return outputs[0] ?? null;
}
`);

const FLAG = generated(`import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { flagCallers } from "../../src/index.ts";

export default async function main() {
  await step("flag", forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"] }, (file) => {
    const root = parse(file, { language: /\\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
    commitChanges(flagCallers(root, file.path).changes);
  }));
  return null;
}
`);

function apply(tree: FileTree, changes: Record<string, string | null>): Record<string, string> {
  const out = { ...tree } as Record<string, string>;
  for (const [path, text] of Object.entries(changes)) {
    if (typeof text === "string") out[path] = text;
    else delete out[path];
  }
  return out;
}

async function run(workflow: string | URL, target: FileTree) {
  const result = await runWorkflow(workflow, { target, host: "quickjs" });
  if (!result.ok) throw new Error(result.steps.find((s) => s.error)?.error ?? result.error ?? "run failed");
  return result;
}

/** One file's text after convertFile, and whether and why it moved. */
export async function convert(source: string, entry = "src/module.js"): Promise<{ text: string; converted: boolean; reason: string | null }> {
  const result = await run(CONVERT, { [entry]: source });
  const changed = result.changes[entry];
  const output = result.output as { converted: boolean; reason: string | null };
  return { text: typeof changed === "string" ? changed : source, ...output };
}

/** The tree after flagCallers on every file (no conversion). */
export async function flagOnly(tree: Record<string, string>): Promise<Record<string, string>> {
  return apply(tree, (await run(FLAG, tree)).changes);
}

const WORKFLOW = new URL("../workflow.ts", import.meta.url);

/** The tree after workflow.ts, and its output. */
export async function workflow(tree: Record<string, string>): Promise<{ tree: Record<string, string>; output: any }> {
  const result = await run(WORKFLOW, tree);
  return { tree: apply(tree, result.changes), output: result.output };
}

/** Every file under `root`, by path relative to it, hidden files included. Missing roots are empty. */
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
  try {
    visit(root, "");
  } catch {
    return {};
  }
  return tree;
}
