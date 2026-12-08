import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { koa } from "../src/index.ts";

export default async function () {
  const result = await step("Koa context flow", forEachFile({ include: ["main.js", "typed.ts"] }, (file) => {
    const language = file.path.endsWith(".ts") ? "typescript" : "javascript";
    const model = koa(language);
    return model.chains(parse(file, { language }).root()).map((chain) => ({
      site: chain.invocation.text(),
      reads: model.contextReads(chain).map(({ read, value }) => [read.text(), value?.text() ?? null]),
    }));
  }));
  if (result.failures.length) throw new Error(JSON.stringify(result.failures));
  return result.outputs.flat();
}
