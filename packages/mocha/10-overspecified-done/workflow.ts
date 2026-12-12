// codemod run . : lists the Mocha 10 tests and hooks whose callback takes
// `done` and also returns a promise: an `async` callback, or one returning
// a `.then()`/`.catch()`/`.finally()` chain, `new Promise(...)` or
// `Promise.*(...)`. Mocha fails these with "Resolution method is
// overspecified". Edits nothing. Built only on @codemod-models/mocha-10.
import { forEachFile, step } from "codemod/workflow";
import { parse, type SgNode } from "codemod/ast-grep";
import { mocha, type TestCall } from "@codemod-models/mocha-10";

interface Overspecified {
  line: number;
  kind: TestCall["kind"];
  /** As written: `it`, `beforeEach`, `it.only`. */
  call: string;
  title: string | null;
  /** The `done` parameter's name. */
  done: string;
  /** `async`, or the promise it returns. */
  why: string;
}

/** Whether a returned expression is a promise: a promise chain, `new Promise`, `Promise.all(...)`. */
function isPromise(n: SgNode): boolean {
  let e: SgNode | null = n;
  while (e?.kind() === "parenthesized_expression" || e?.kind() === "await_expression") e = e.children().find((c) => c.isNamed()) ?? null;
  if (!e) return false;
  if (e.kind() === "new_expression") return e.field("constructor")?.text() === "Promise";
  if (e.kind() !== "call_expression") return false;
  const fn = e.field("function");
  if (fn?.kind() !== "member_expression") return false;
  return ["then", "catch", "finally"].includes(fn.field("property")?.text() ?? "") || fn.field("object")?.text() === "Promise";
}

export default async function main() {
  const { outputs } = await step(
    "Find done callbacks that also return a promise",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      if (!/\b(it|specify|test|before|after|beforeEach|afterEach|setup|teardown|suiteSetup|suiteTeardown)\b/.test(file.text)) return undefined;
      const mt = mocha();
      try {
        mt.projectOf(file.path);
      } catch {
        return undefined; // not in a Mocha 10 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const found: Overspecified[] = [];
      for (const c of mt.findDoneCallbacks(root)) {
        const promise = c.returned.find(isPromise);
        if (!c.async && !promise) continue;
        found.push({
          line: c.node.range().start.line + 1,
          kind: c.kind,
          call: c.calleeNode.text().replace(/\s+/g, ""),
          title: c.title,
          done: c.doneNode!.text(),
          why: c.async ? "async" : `returns ${promise!.text().replace(/\s+/g, " ").slice(0, 60)}`,
        });
      }
      return found.length ? { file: file.path, overspecified: found } : undefined;
    }),
  );
  return { files: outputs, overspecified: outputs.reduce((n, f) => n + f.overspecified.length, 0) };
}
