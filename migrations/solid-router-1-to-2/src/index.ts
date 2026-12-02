import type { SgNode } from "codemod/ast-grep";
import { solidRouter as router1, type Link, type Navigation, type Router } from "@codemod-models/solid-router-1";
import * as migrate from "./migrate.ts";

export type { Change } from "./migrate.ts";
export { MOVED_TO_WEB, REMOVED, RENAMED } from "./modules.ts";
export { migrateCreateAsync, migrateImports, migrateLink, migrateNavigate, migrateRouter } from "./migrate.ts";

/** Whether `migrateRouter` can turn this 1.x router into `createRouter`. */
export const canMigrateRouter = (router: Router): boolean => !migrate.routerProblem(router);
/** Whether `migrateLink` can turn this `<A>` into `<a>`. */
export const canMigrateLink = (link: Link): boolean => !migrate.linkProblem(link);
/** Whether `migrateNavigate` can turn this `<Navigate>` into a `useNavigate()` call. */
export const canMigrateNavigate = (navigation: Navigation): boolean => !migrate.navigateProblem(navigation);
/** Whether `migrateCreateAsync` can turn this `createAsync` call into `createMemo`. */
export const canMigrateCreateAsync = (call: SgNode): boolean => !migrate.createAsyncProblem(call);

/**
 * Every 1.x → 2.x rewrite in `root`'s file that can be done safely, for one
 * `commitChanges()`. What can't migrate is left as it was, with its import.
 *
 * @throws where `migrateImports` does: a namespace import of
 * `@solidjs/router`, or a use of an export 2.x removed with no mechanical
 * replacement.
 */
export function migrateFile(root: SgNode): migrate.Change[] {
  const m = router1();
  return [
    ...migrate.migrateImports(root),
    ...m.findRouters(root).filter(canMigrateRouter).flatMap(migrate.migrateRouter),
    ...m.findLinks(root).filter(canMigrateLink).flatMap(migrate.migrateLink),
    ...m.findNavigations(root).filter(canMigrateNavigate).flatMap(migrate.migrateNavigate),
    ...m.findApiCalls(root, ["createAsync"]).map((c) => c.node).filter(canMigrateCreateAsync).flatMap(migrate.migrateCreateAsync),
  ];
}
