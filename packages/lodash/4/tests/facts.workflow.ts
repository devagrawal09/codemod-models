import { inspect, bindingBlocker } from "../src/index.ts";
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";

export default async function main() {
  const { outputs } = await step("read Lodash facts", forEachFile({ include: "fixture.ts", language: "typescript" }, (file) => {
    const facts = inspect(parse(file).root());
    return facts.bindings.map((item) => ({
      module: item.module,
      member: item.member,
      method: item.method,
      local: item.local?.text() ?? null,
      form: item.form,
      blocker: bindingBlocker(facts, item),
      otherUses: item.otherUses.length,
      calls: item.calls.map((call) => [call.args.length, call.optional, call.typeArguments, call.comments]),
    }));
  }));
  return outputs[0];
}
