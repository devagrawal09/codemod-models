import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { solidRouter } from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
  const model = solidRouter;
  const result = (() => {
return solidRouter().findNavigations(root).map((n) => [n.kind, n.toNode.text()]);
  })();
  if (result && result.commit) { commitChanges(result.commit); return undefined; }
  return result;
}
