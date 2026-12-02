import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { solidRouter } from "../../src/index.ts";
export default function (file) {
  const root = parse(file).root();
  const model = solidRouter;
  const result = (() => {
const m = solidRouter();
  return { commit: [
    ...m.migrateImports(root),
    ...m.findRouters(root).filter(m.canMigrateRouter).flatMap(m.migrateRouter),
    ...m.findLinks(root).filter(m.canMigrateLink).flatMap(m.migrateLink),
    ...m.findNavigations(root).filter(m.canMigrateNavigate).flatMap(m.migrateNavigate),
    ...m.findApiCalls(root, ["createAsync"]).map((c) => c.node).filter(m.canMigrateCreateAsync).flatMap(m.migrateCreateAsync),
  ] };
  })();
  if (result && result.commit) { commitChanges(result.commit); return undefined; }
  return result;
}
