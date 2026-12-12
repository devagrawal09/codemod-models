import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { findCalls, formatOf } from "@codemod-models/date-fns-3";

export default async function main() {
  const result = await step("List date-fns format patterns", forEachFile({
    include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"],
  }, (file) => {
    if (!/date-fns/.test(file.text ?? "")) return undefined;
    const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
    const formats = findCalls(root).flatMap((call) => {
      const format = formatOf(call);
      return format ? [{
        line: call.node.range().start.line + 1,
        module: call.binding.module,
        callee: call.node.field("function")?.text(),
        pattern: format.literalPattern,
        patternSource: format.pattern?.text() ?? null,
        options: format.options?.text() ?? null,
        optional: call.optional,
      }] : [];
    });
    return formats.length ? { file: file.path, formats } : undefined;
  }));
  return { files: result.outputs.filter((o) => !!o) };
}
