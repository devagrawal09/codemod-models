// codemod run . : lists, per file, the Vitest 3 tests that assert nothing but
// snapshots, and the ones that assert nothing at all. Edits nothing. Built
// only on @codemod-models/vitest-3.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { vitest } from "@codemod-models/vitest-3";

interface Row {
  line: number;
  title: string | null;
  /** The suites it is in, outer first. */
  path: string[];
  /** Its snapshot matchers (none for a test with no assertions). */
  matchers: string[];
  /** It calls code outside the assertion calls the model reads (e.g. a helper or `expect.assertions(n)`). */
  callsCode: boolean;
}

export default async function main() {
  const { outputs } = await step(
    "Find snapshot-only and assertion-free Vitest tests",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      const vt = vitest();
      try {
        vt.projectOf(file.path);
      } catch {
        return undefined; // not in a Vitest 3 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const calls = vt.findTestCalls(root);
      if (!calls.length) return undefined;
      const assertions = vt.findAssertions(root);
      const assertCalls = vt.findAssertCalls(root);
      const assertOwners = new Set(assertCalls.map((a) => a.owner));
      const knownCalls = [...assertions, ...assertCalls];
      const snapshotOnly: Row[] = [];
      const noAssertions: Row[] = [];
      for (const test of calls) {
        // A test without a body (`.todo`) or that never runs (`.skip`) has nothing to judge.
        if (test.kind !== "test" || !test.fn || test.skipped || assertOwners.has(test.index)) continue;
        const own = assertions.filter((a) => a.owner === test.index);
        const callsCode = test.fn.findAll({ rule: { kind: "call_expression" } }).some((c) => !knownCalls.some((a) => a.node.range().start.index <= c.range().start.index && c.range().end.index <= a.node.range().end.index));
        const path: string[] = [];
        for (let p = test.parent; p !== null; p = calls[p].parent) path.unshift(calls[p].title ?? "<dynamic>");
        const row = { line: test.node.range().start.line + 1, title: test.title, path, matchers: own.map((a) => a.matcher), callsCode };
        if (own.length && own.every((a) => a.snapshot)) snapshotOnly.push(row);
        else if (!own.length) noAssertions.push(row);
      }
      return snapshotOnly.length || noAssertions.length ? { file: file.path, snapshotOnly, noAssertions } : undefined;
    }),
  );
  return {
    files: outputs,
    snapshotOnly: outputs.reduce((n, f) => n + f.snapshotOnly.length, 0),
    noAssertions: outputs.reduce((n, f) => n + f.noAssertions.length, 0),
  };
}
