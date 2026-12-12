// codemod run . : lists, per file, the Enzyme 3 wrapper calls that reach
// into a component's implementation (`state`, `setState`, `instance`,
// `context`, `setContext`): what blocks a move to Testing Library, which
// sees only the rendered DOM. Edits nothing. Built only on
// @codemod-models/enzyme-3.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { enzyme } from "@codemod-models/enzyme-3";

interface Reach {
  line: number;
  /** `state`, `instance`, ... */
  method: string;
  /** The chain as written, up to the call: `wrapper.find(Child).instance()`. */
  call: string;
  /** The wrapper variable and how it was rendered. */
  wrapper: string;
  render: string | null;
}

export default async function main() {
  const { outputs } = await step(
    "Find Enzyme wrapper calls into component implementation",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      if (!/enzyme/.test(file.text) || !/\b(state|setState|instance|context|setContext)\b/.test(file.text)) return undefined;
      const ez = enzyme();
      try {
        ez.projectOf(file.path);
      } catch {
        return undefined; // not in an Enzyme 3 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const reaches: Reach[] = ez.findImplementationUses(root).map((u) => ({
        line: u.step.node.range().start.line + 1,
        method: u.step.method,
        call: u.step.node.text().replace(/\s+/g, " "),
        wrapper: u.use.ref.text(),
        render: u.render?.api ?? null,
      }));
      return reaches.length ? { file: file.path, reaches } : undefined;
    }),
  );
  const byMethod: Record<string, number> = {};
  for (const f of outputs) for (const r of f.reaches) byMethod[r.method] = (byMethod[r.method] ?? 0) + 1;
  return { files: outputs, total: outputs.reduce((n, f) => n + f.reaches.length, 0), byMethod };
}
