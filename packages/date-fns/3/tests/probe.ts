import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { findBindings, findCalls, formatOf } from "../src/index.ts";

export default async function main() {
  const result = await step("test date-fns model", forEachFile("*.ts", (file) => {
    const root = parse(file, { language: "typescript" }).root();
    const bindings = findBindings(root);
    return {
      bindings: bindings.map((b) => [b.module, b.imported, b.local.text(), b.form]),
      calls: findCalls(root, bindings).map((c) => {
        const format = formatOf(c);
        return [c.api, c.optional, format?.date?.text() ?? null, format?.literalPattern ?? null,
          format?.options?.text() ?? null];
      }),
    };
  }));
  return result.outputs[0];
}
