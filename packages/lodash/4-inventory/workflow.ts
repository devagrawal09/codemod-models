import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { bindingBlocker, inspect } from "@codemod-models/lodash-4";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"];

interface Load {
  file: string;
  line: number;
  module: string;
  member: string | null;
  form: string;
  local: string | null;
  blocker: string | null;
  otherUses: number;
  calls: { line: number; arguments: string[]; optional: boolean; typeArguments: boolean; comments: boolean }[];
}

export default async function main() {
  const result = await step(
    "List Lodash loads and direct calls",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/lodash/.test(file.text ?? "")) return undefined;
      const facts = inspect(parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root());
      return facts.bindings.map((binding): Load => ({
        file: file.path,
        line: binding.load.node.range().start.line + 1,
        module: binding.module,
        member: binding.member,
        form: binding.form,
        local: binding.local?.text() ?? null,
        blocker: bindingBlocker(facts, binding),
        otherUses: binding.otherUses.length,
        calls: binding.calls.map((call) => ({
          line: call.node.range().start.line + 1,
          arguments: call.args.map((arg) => arg.kind()),
          optional: call.optional,
          typeArguments: call.typeArguments,
          comments: call.comments,
        })),
      }));
    }),
  );
  const loads = result.outputs.filter((o): o is Load[] => Array.isArray(o)).flat()
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { loads, counts: { loads: loads.length, directCalls: loads.reduce((sum, l) => sum + l.calls.length, 0) } };
}
