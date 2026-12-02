// Moves code onto Zod 4's root imports and off its deprecated APIs, and
// returns, per file, the deprecated uses left for a person to change.
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { zod } from "@codemod-models/zod-4";

export default async () => {
  await step("Tidy Zod 4 code", forEachFile("src/**/*.{ts,tsx}", (file) => {
    const root = parse(file).root();
    const { useRootImport, replaceDeprecated, findDeprecated } = zod();
    const left = findDeprecated(root).filter((d) => !d.fixable).map((d) => `${d.api}: ${d.reason}`);
    commitChanges([...useRootImport(root), ...replaceDeprecated(root)]);
    return left;
  }));
};
