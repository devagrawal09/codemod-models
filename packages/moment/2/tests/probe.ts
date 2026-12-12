import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { configurationOf, findBindings, findCalls, inputOf } from "../src/index.ts";

export default async function main() {
  const result = await step("test Moment model", forEachFile("*.ts", (file) => {
    const root = parse(file, { language: "typescript" }).root();
    return {
      bindings: findBindings(root).map((b) => [b.module, b.form, b.local?.text() ?? null]),
      calls: findCalls(root).map((c) => [c.binding.local?.text(), inputOf(c), c.modified,
        c.members.map((m) => [m.name, m.args?.length ?? null, m.modified])]),
      configuration: configurationOf(root).map((n) => n.text()),
    };
  }));
  return result.outputs[0];
}
