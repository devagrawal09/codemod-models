import { mkdirSync, writeFileSync } from "node:fs";
import { assertTree, runCallback } from "codemod/testing";

const dir = new URL("./.callbacks/", import.meta.url);
let count = 0;

/** A package.json still on Solid Router 1.x, as a migration finds it. */
export const ROUTER_1 = { "package.json": JSON.stringify({ dependencies: { "solid-js": "^1.9.0", "@solidjs/router": "^0.15.3" } }) };

function callbackFile(body: string): URL {
  mkdirSync(dir, { recursive: true });
  const file = new URL(`cb${process.pid}_${count++}.ts`, dir);
  writeFileSync(
    file,
    `import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { solidRouter as router1 } from "@codemod-models/solid-router-1";
import * as migration from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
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

/** Run `body` (with `file`, `root`, `router1` and `migration` in scope) on each .tsx file of `target`; returns what it returned, by file. */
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
