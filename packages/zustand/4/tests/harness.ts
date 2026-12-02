import { mkdirSync, writeFileSync } from "node:fs";
import { runCallback } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
let count = 0;

/** A package.json declaring Zustand 4. */
export const ZUSTAND_4 = { "package.json": JSON.stringify({ dependencies: { react: "^18.3.0", zustand: "^4.5.7" } }) };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { zustand } from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
${body}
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

/** Run `body` and return the error each file failed with. */
export async function failures(body: string, target: Record<string, string>): Promise<string[]> {
  const run = await runCallback(callbackFile(body), { target, language: "tsx" });
  return run.failures.map((f) => f.error);
}
