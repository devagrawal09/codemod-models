import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { solidRouter } from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
  const model = solidRouter;
  const result = (() => {
return { commit: solidRouter().migrateImports(root) };
  })();
  if (result && result.commit) { commitChanges(result.commit); return undefined; }
  return result;
}
