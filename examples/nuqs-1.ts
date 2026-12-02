// Lists every URL query state with its URL key, parser type and default, and
// how many times its setter is called.
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { nuqs1 } from "@codemod-models/nuqs-1";

export default async () => {
  await step("List search params", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const { findQueryStates, findSetterCalls } = nuqs1();
    return findQueryStates(root).map((state) => ({
      keys: state.keys.map((k) => [k.urlKey, k.parser?.type ?? null, k.parser?.defaultValue ?? null]),
      setters: findSetterCalls(state).length,
    }));
  }));
};
