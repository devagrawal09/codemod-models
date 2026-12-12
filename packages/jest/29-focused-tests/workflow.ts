// codemod run . : lists, per file, the focused tests and suites (`.only`,
// `fit`, `fdescribe`) and the skipped ones (`.skip`, `xit`, `xtest`,
// `xdescribe`, `.todo`) of every Jest 29 project. Edits nothing. Built only on
// @codemod-models/jest-29.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { jest, type TestCall } from "@codemod-models/jest-29";

interface Mark {
  line: number;
  kind: "test" | "suite";
  /** As written: `it.only`, `fit`, `xdescribe`, `test.skip.each(...)`. */
  call: string;
  title: string | null;
}

const mark = (c: TestCall): Mark => ({
  line: c.node.range().start.line + 1,
  kind: c.kind === "suite" ? "suite" : "test",
  call: c.calleeNode.text().replace(/\s+/g, ""),
  title: c.title,
});

export default async function main() {
  const { outputs } = await step(
    "Find focused and skipped Jest tests",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      if (!/\b(only|skip|todo|fit|fdescribe|xit|xtest|xdescribe)\b/.test(file.text)) return undefined;
      const jt = jest();
      try {
        jt.projectOf(file.path);
      } catch {
        return undefined; // not in a Jest 29 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const calls = jt.findTestCalls(root).filter((c) => c.kind !== "hook");
      const focused = calls.filter((c) => c.focused).map(mark);
      const skipped = calls.filter((c) => c.skipped).map(mark);
      return focused.length || skipped.length ? { file: file.path, focused, skipped } : undefined;
    }),
  );
  return {
    files: outputs,
    focused: outputs.reduce((n, f) => n + f.focused.length, 0),
    skipped: outputs.reduce((n, f) => n + f.skipped.length, 0),
  };
}
