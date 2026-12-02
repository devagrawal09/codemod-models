import { mkdirSync, writeFileSync } from "node:fs";
import { assertTree, runCallback } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
let count = 0;

/** Zustand 4 and 5 package.json files for a target. */
export const ZUSTAND_4 = { "package.json": JSON.stringify({ dependencies: { react: "^18.3.0", zustand: "^4.5.7" } }) };
export const ZUSTAND_5 = { "package.json": JSON.stringify({ dependencies: { react: "^19.0.0", zustand: "^5.0.0" } }) };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { zustand } from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
  const model = zustand;
  const result = (() => {
${body}
  })();
  if (result && result.commit) { commitChanges(result.commit); return undefined; }
  return result;
}
`,
  );
  return file;
}

/** Run `body` (with `file`, `root` and `zustand` in scope) on each .tsx file of `target`; returns what it returned, by file. */
export async function read(body: string, target: Record<string, string>): Promise<Record<string, unknown>> {
  const run = await runCallback(callbackFile(body), { target, language: "tsx" });
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return Object.fromEntries(run.outputs.map((o) => [o.file, o.data]));
}

/** Run `body`, which returns `{ commit: changes }`, and compare the files it leaves with `expected`. */
export async function rewrites(body: string, target: Record<string, string>, expected: Record<string, string>): Promise<void> {
  const run = await runCallback(callbackFile(body), { target, language: "tsx" });
  assertTree(run, { ...target, ...expected });
}

/** Run `body` and return the error each file failed with. */
export async function failures(body: string, target: Record<string, string>): Promise<string[]> {
  const run = await runCallback(callbackFile(body), { target, language: "tsx" }).catch((e) => ({ failures: [{ path: "", error: String(e) }] }));
  return run.failures.map((f) => f.error);
}
